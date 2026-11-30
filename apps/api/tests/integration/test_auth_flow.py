"""Integration tests: register, OTP verification, resend, login."""

from datetime import timedelta

from sqlalchemy import select

from app.common.utils import utcnow
from app.core.config import settings
from app.modules.auth.models import EmailOtp
from app.modules.users.models import User
from tests.integration.helpers import (
    DEFAULT_EMAIL,
    DEFAULT_PASSWORD,
    LOGIN_URL,
    RESEND_URL,
    VERIFY_URL,
    login,
    register_user,
    registered_and_verified,
    verify_last_email,
)


def _wrong_code(code: str) -> str:
    return "000000" if code != "000000" else "111111"


async def test_register_success(client, sent_emails, db_session):
    response = await register_user(client, email="New.User@Example.COM")
    assert response.status_code == 201
    assert "message" in response.json()
    assert len(sent_emails) == 1
    user = (
        await db_session.execute(select(User).where(User.email == "new.user@example.com"))
    ).scalar_one()
    assert user.is_email_verified is False
    assert user.kyc_status.value == "not_started"
    assert user.locale == "ar"
    assert sent_emails[0][0] == user.id
    code = sent_emails[0][1]
    assert len(code) == 6 and code.isdigit()
    assert code not in response.text
    assert "verify-email?token" not in response.text
    stored = (await db_session.execute(select(EmailOtp))).scalar_one()
    assert stored.code_hash != code
    assert stored.attempts == 0
    assert stored.used_at is None


async def test_register_duplicate_email_same_response(client, sent_emails, db_session):
    first = await register_user(client)
    second = await register_user(
        client, full_name="Impostor", password="An0therPass!"
    )
    assert first.status_code == second.status_code == 201
    assert first.json() == second.json()
    assert len(sent_emails) == 1
    users = (await db_session.execute(select(User))).scalars().all()
    assert len(users) == 1


async def test_register_weak_password_rejected(client, sent_emails, db_session):
    response = await register_user(client, password="weakpassword")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "WEAK_PASSWORD"
    assert sent_emails == []
    users = (await db_session.execute(select(User))).scalars().all()
    assert users == []


async def test_verify_success(client, sent_emails, db_session):
    await register_user(client)
    response, code = await verify_last_email(client, sent_emails)
    assert response.status_code == 200
    user = (
        await db_session.execute(select(User).where(User.email == DEFAULT_EMAIL))
    ).scalar_one()
    assert user.is_email_verified is True
    stored = (await db_session.execute(select(EmailOtp))).scalar_one()
    assert stored.used_at is not None
    assert stored.code_hash != code


async def test_verify_wrong_code(client, sent_emails, db_session):
    await register_user(client)
    code = sent_emails[-1][1]
    response = await client.post(
        VERIFY_URL, json={"email": DEFAULT_EMAIL, "code": _wrong_code(code)}
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "OTP_INVALID"
    stored = (await db_session.execute(select(EmailOtp))).scalar_one()
    assert stored.attempts == 1
    assert stored.used_at is None
    user = (
        await db_session.execute(select(User).where(User.email == DEFAULT_EMAIL))
    ).scalar_one()
    assert user.is_email_verified is False
    success = await client.post(
        VERIFY_URL, json={"email": DEFAULT_EMAIL, "code": code}
    )
    assert success.status_code == 200


async def test_verify_expired_code(client, sent_emails, db_session):
    await register_user(client)
    code = sent_emails[-1][1]
    stored = (await db_session.execute(select(EmailOtp))).scalar_one()
    stored.expires_at = utcnow() - timedelta(minutes=1)
    await db_session.commit()
    response = await client.post(
        VERIFY_URL, json={"email": DEFAULT_EMAIL, "code": code}
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "OTP_EXPIRED"
    await db_session.refresh(stored)
    assert stored.attempts == 0


async def test_verify_attempts_exceeded(client, sent_emails, db_session):
    await register_user(client)
    code = sent_emails[-1][1]
    wrong = _wrong_code(code)
    for attempt in range(settings.OTP_MAX_ATTEMPTS):
        response = await client.post(
            VERIFY_URL, json={"email": DEFAULT_EMAIL, "code": wrong}
        )
        if attempt == settings.OTP_MAX_ATTEMPTS - 1:
            assert response.status_code == 400
            assert response.json()["error"]["code"] == "OTP_ATTEMPTS_EXCEEDED"
        else:
            assert response.status_code == 400
            assert response.json()["error"]["code"] == "OTP_INVALID"
    stored = (await db_session.execute(select(EmailOtp))).scalar_one()
    assert stored.attempts == settings.OTP_MAX_ATTEMPTS
    assert stored.used_at is not None
    correct = await client.post(
        VERIFY_URL, json={"email": DEFAULT_EMAIL, "code": code}
    )
    assert correct.status_code == 400
    assert correct.json()["error"]["code"] == "OTP_INVALID"


async def test_verify_reused_code(client, sent_emails):
    await register_user(client)
    response, code = await verify_last_email(client, sent_emails)
    assert response.status_code == 200
    again = await client.post(
        VERIFY_URL, json={"email": DEFAULT_EMAIL, "code": code}
    )
    assert again.status_code == 400
    assert again.json()["error"]["code"] == "OTP_INVALID"


async def test_verify_unknown_code(client):
    response = await client.post(
        VERIFY_URL, json={"email": DEFAULT_EMAIL, "code": "123456"}
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "OTP_INVALID"


async def test_login_before_verification_blocked(client, sent_emails):
    await register_user(client)
    response = await login(client)
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "EMAIL_NOT_VERIFIED"
    assert settings.COOKIE_NAME not in response.cookies


async def test_login_success_sets_cookie(client, sent_emails):
    await registered_and_verified(client, sent_emails)
    response = await login(client)
    assert response.status_code == 200
    body = response.json()
    assert body["access_token"]
    assert body["token_type"] == "bearer"
    assert body["user"]["email"] == DEFAULT_EMAIL
    assert body["user"]["full_name"] == "Test User"
    assert body["user"]["kyc_status"] == "not_started"
    assert "id" in body["user"]
    assert settings.COOKIE_NAME in response.cookies
    set_cookie = response.headers["set-cookie"].lower()
    assert "httponly" in set_cookie
    assert "samesite=lax" in set_cookie
    assert "secure" not in set_cookie
    assert settings.COOKIE_NAME not in response.text


async def test_login_wrong_password_and_unknown_email_identical(client, sent_emails):
    await registered_and_verified(client, sent_emails)
    wrong_password = await login(client, password="Wr0ngPassword!")
    unknown_email = await login(client, email="nobody@example.com")
    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()
    assert wrong_password.json()["error"]["code"] == "INVALID_CREDENTIALS"


async def test_resend_verification_invalidates_old_codes(client, sent_emails):
    await register_user(client)
    old_code = sent_emails[-1][1]
    response = await client.post(RESEND_URL, json={"email": DEFAULT_EMAIL})
    assert response.status_code == 200
    assert len(sent_emails) == 2
    old = await client.post(
        VERIFY_URL, json={"email": DEFAULT_EMAIL, "code": old_code}
    )
    assert old.status_code == 400
    assert old.json()["error"]["code"] == "OTP_INVALID"
    response, _ = await verify_last_email(client, sent_emails)
    assert response.status_code == 200


async def test_resend_unknown_email_same_response(client, sent_emails):
    await register_user(client)
    known = await client.post(RESEND_URL, json={"email": DEFAULT_EMAIL})
    unknown = await client.post(RESEND_URL, json={"email": "nobody@example.com"})
    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()
    assert "verification code" in known.json()["message"]
    assert "link" not in known.json()["message"].lower()
    assert len(sent_emails) == 2


async def test_resend_cooldown(client, sent_emails):
    await register_user(client)
    first = await client.post(RESEND_URL, json={"email": DEFAULT_EMAIL})
    assert first.status_code == 200
    assert len(sent_emails) == 2
    second = await client.post(RESEND_URL, json={"email": DEFAULT_EMAIL})
    assert second.status_code == 200
    assert second.json() == first.json()
    assert len(sent_emails) == 2


async def test_resend_for_verified_user_does_not_send(client, sent_emails):
    await registered_and_verified(client, sent_emails)
    count = len(sent_emails)
    response = await client.post(RESEND_URL, json={"email": DEFAULT_EMAIL})
    assert response.status_code == 200
    assert len(sent_emails) == count


async def test_login_normalizes_email(client, sent_emails):
    await registered_and_verified(client, sent_emails)
    response = await client.post(
        LOGIN_URL, json={"email": "USER@Example.com", "password": DEFAULT_PASSWORD}
    )
    assert response.status_code == 200
