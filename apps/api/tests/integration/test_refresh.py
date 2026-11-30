"""Integration tests: refresh rotation, reuse detection, logout."""

from datetime import timedelta

from sqlalchemy import select

from app.common.utils import utcnow
from app.core.config import settings
from app.modules.auth.models import RefreshToken
from tests.integration.helpers import (
    LOGOUT_URL,
    REFRESH_URL,
    login,
    post_with_refresh_cookie,
    refresh_cookie,
    registered_and_verified,
)


async def test_refresh_rotation(client, sent_emails, db_session):
    await registered_and_verified(client, sent_emails)
    first_login = await login(client)
    old_raw = refresh_cookie(first_login)
    response = await post_with_refresh_cookie(client, REFRESH_URL, old_raw)
    assert response.status_code == 200
    assert response.json()["access_token"]
    new_raw = refresh_cookie(response)
    assert new_raw != old_raw
    tokens = (await db_session.execute(select(RefreshToken))).scalars().all()
    assert len(tokens) == 2
    revoked = [t for t in tokens if t.revoked_at is not None]
    assert len(revoked) == 1


async def test_refresh_reuse_revokes_all_sessions(client, sent_emails, db_session):
    await registered_and_verified(client, sent_emails)
    session_one = refresh_cookie(await login(client))
    session_two = refresh_cookie(await login(client))

    rotated = await post_with_refresh_cookie(client, REFRESH_URL, session_one)
    assert rotated.status_code == 200
    session_one_new = refresh_cookie(rotated)

    reuse = await post_with_refresh_cookie(client, REFRESH_URL, session_one)
    assert reuse.status_code == 401
    assert reuse.json()["error"]["code"] == "INVALID_REFRESH_TOKEN"

    for raw in (session_two, session_one_new):
        response = await post_with_refresh_cookie(client, REFRESH_URL, raw)
        assert response.status_code == 401
    tokens = (await db_session.execute(select(RefreshToken))).scalars().all()
    assert all(t.revoked_at is not None for t in tokens)


async def test_refresh_without_cookie(client):
    response = await post_with_refresh_cookie(client, REFRESH_URL, None)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "INVALID_REFRESH_TOKEN"


async def test_refresh_unknown_token(client):
    response = await post_with_refresh_cookie(client, REFRESH_URL, "unknown-token")
    assert response.status_code == 401


async def test_refresh_expired_token(client, sent_emails, db_session):
    await registered_and_verified(client, sent_emails)
    raw = refresh_cookie(await login(client))
    stored = (await db_session.execute(select(RefreshToken))).scalar_one()
    stored.expires_at = utcnow() - timedelta(days=1)
    await db_session.commit()
    response = await post_with_refresh_cookie(client, REFRESH_URL, raw)
    assert response.status_code == 401


async def test_logout_revokes_and_clears_cookie(client, sent_emails):
    await registered_and_verified(client, sent_emails)
    raw = refresh_cookie(await login(client))
    response = await post_with_refresh_cookie(client, LOGOUT_URL, raw)
    assert response.status_code == 200
    set_cookie = response.headers["set-cookie"].lower()
    assert settings.COOKIE_NAME in set_cookie
    assert "max-age=0" in set_cookie or "expires=" in set_cookie
    after = await post_with_refresh_cookie(client, REFRESH_URL, raw)
    assert after.status_code == 401


async def test_logout_without_cookie_still_ok(client):
    response = await post_with_refresh_cookie(client, LOGOUT_URL, None)
    assert response.status_code == 200
