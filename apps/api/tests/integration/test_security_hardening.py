"""Integration tests for security hardening fixes."""

import uuid

from redis.exceptions import ConnectionError as RedisConnectionError

from app.core.redis import get_redis
from app.core.security import generate_otp, generate_refresh_token, hash_otp, hash_token
from app.main import app
from app.modules.auth import repository as auth_repository
from app.modules.email import tasks as email_tasks
from app.modules.users import repository as users_repository
from tests.integration.helpers import (
    DEFAULT_EMAIL,
    RESEND_URL,
    VERIFY_URL,
    login,
    register_user,
)


class DownRedis:
    def pipeline(self, transaction=True):
        raise RedisConnectionError("redis is down")


async def test_redis_outage_fails_closed_with_503(client):
    app.dependency_overrides[get_redis] = lambda: DownRedis()
    response = await login(client)
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "SERVICE_UNAVAILABLE"


async def test_rate_limit_key_always_has_ttl(client, fake_redis):
    await login(client, password="Wr0ngPassword!")
    keys = await fake_redis.keys("rl:login:*")
    assert len(keys) == 1
    assert await fake_redis.ttl(keys[0]) > 0


async def test_register_survives_broker_outage(client, monkeypatch, db_session):
    def broken_enqueue(user_id, code):
        raise RedisConnectionError("broker is down")

    monkeypatch.setattr(email_tasks, "enqueue_verification_email", broken_enqueue)
    response = await register_user(client)
    assert response.status_code == 201
    from sqlalchemy import select

    from app.modules.users.models import User

    user = (
        await db_session.execute(select(User).where(User.email == DEFAULT_EMAIL))
    ).scalar_one()
    assert user.is_email_verified is False


async def test_resend_survives_broker_outage(client, sent_emails, monkeypatch):
    await register_user(client)

    def broken_enqueue(user_id, code):
        raise RedisConnectionError("broker is down")

    monkeypatch.setattr(email_tasks, "enqueue_verification_email", broken_enqueue)
    response = await client.post(RESEND_URL, json={"email": DEFAULT_EMAIL})
    assert response.status_code == 200


async def test_whitespace_full_name_rejected(client):
    response = await register_user(client, full_name="   ")
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


async def test_email_otp_single_use_is_atomic(db_session):
    user = await users_repository.create_user(
        db_session,
        full_name="Race User",
        email=f"race-{uuid.uuid4()}@example.com",
        password_hash="x",
    )
    otp = await auth_repository.create_otp(
        db_session, user.id, hash_otp(generate_otp())
    )
    await db_session.commit()
    assert await auth_repository.mark_otp_used(db_session, otp.id)
    assert not await auth_repository.mark_otp_used(db_session, otp.id)
    await db_session.commit()


async def test_refresh_revocation_is_atomic(db_session):
    user = await users_repository.create_user(
        db_session,
        full_name="Race User",
        email=f"race-{uuid.uuid4()}@example.com",
        password_hash="x",
    )
    token = await auth_repository.create_refresh_token(
        db_session,
        user.id,
        hash_token(generate_refresh_token()),
        user_agent=None,
        ip=None,
    )
    await db_session.commit()
    assert await auth_repository.revoke_refresh_token(db_session, token)
    assert not await auth_repository.revoke_refresh_token(db_session, token)
    await db_session.commit()


async def test_verify_email_endpoint_rate_limited(client):
    for _ in range(20):
        response = await client.post(
            VERIFY_URL, json={"email": DEFAULT_EMAIL, "code": "123456"}
        )
        assert response.status_code == 400
    limited = await client.post(
        VERIFY_URL, json={"email": DEFAULT_EMAIL, "code": "123456"}
    )
    assert limited.status_code == 429
    assert limited.json()["error"]["code"] == "RATE_LIMITED"
    assert int(limited.headers["Retry-After"]) > 0
