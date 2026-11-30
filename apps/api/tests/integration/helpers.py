"""Helpers for auth integration tests."""

from httpx import AsyncClient

from app.core.config import settings

REGISTER_URL = "/api/v1/auth/register"
VERIFY_URL = "/api/v1/auth/verify-email"
RESEND_URL = "/api/v1/auth/resend-verification"
LOGIN_URL = "/api/v1/auth/login"
REFRESH_URL = "/api/v1/auth/refresh"
LOGOUT_URL = "/api/v1/auth/logout"
ME_URL = "/api/v1/users/me"

DEFAULT_EMAIL = "user@example.com"
DEFAULT_PASSWORD = "Str0ngPass!"


async def register_user(
    client: AsyncClient,
    email: str = DEFAULT_EMAIL,
    password: str = DEFAULT_PASSWORD,
    full_name: str = "Test User",
    locale: str = "ar",
):
    return await client.post(
        REGISTER_URL,
        json={
            "full_name": full_name,
            "email": email,
            "password": password,
            "locale": locale,
        },
    )


async def verify_last_email(
    client: AsyncClient, sent_emails: list, email: str = DEFAULT_EMAIL
):
    code = sent_emails[-1][1]
    response = await client.post(VERIFY_URL, json={"email": email, "code": code})
    return response, code


async def login(
    client: AsyncClient,
    email: str = DEFAULT_EMAIL,
    password: str = DEFAULT_PASSWORD,
):
    return await client.post(LOGIN_URL, json={"email": email, "password": password})


async def registered_and_verified(client: AsyncClient, sent_emails: list):
    response = await register_user(client)
    assert response.status_code == 201
    response, _ = await verify_last_email(client, sent_emails)
    assert response.status_code == 200


def refresh_cookie(response) -> str:
    return response.cookies[settings.COOKIE_NAME]


async def post_with_refresh_cookie(client: AsyncClient, url: str, raw: str | None):
    client.cookies.delete(settings.COOKIE_NAME)
    if raw is not None:
        client.cookies.set(settings.COOKIE_NAME, raw)
    try:
        return await client.post(url)
    finally:
        client.cookies.delete(settings.COOKIE_NAME)
