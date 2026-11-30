"""Integration tests: Redis-backed rate limiting."""

from tests.integration.helpers import (
    DEFAULT_EMAIL,
    RESEND_URL,
    login,
    register_user,
)


async def test_login_rate_limit(client, sent_emails):
    for _ in range(5):
        response = await login(client, password="Wr0ngPassword!")
        assert response.status_code == 401
    limited = await login(client, password="Wr0ngPassword!")
    assert limited.status_code == 429
    body = limited.json()
    assert body["error"]["code"] == "RATE_LIMITED"
    retry_after = int(limited.headers["Retry-After"])
    assert 0 < retry_after <= 15 * 60


async def test_login_rate_limit_per_email(client, sent_emails):
    for _ in range(5):
        await login(client, password="Wr0ngPassword!")
    other = await login(client, email="other@example.com", password="Wr0ngPassword!")
    assert other.status_code == 401


async def test_register_rate_limit(client, sent_emails):
    for i in range(5):
        response = await register_user(client, email=f"user{i}@example.com")
        assert response.status_code == 201
    limited = await register_user(client, email="user5@example.com")
    assert limited.status_code == 429
    assert limited.json()["error"]["code"] == "RATE_LIMITED"
    assert int(limited.headers["Retry-After"]) > 0


async def test_resend_rate_limit_per_email(client, sent_emails):
    for _ in range(3):
        response = await client.post(RESEND_URL, json={"email": DEFAULT_EMAIL})
        assert response.status_code == 200
    limited = await client.post(RESEND_URL, json={"email": DEFAULT_EMAIL})
    assert limited.status_code == 429
    assert limited.json()["error"]["code"] == "RATE_LIMITED"
    assert int(limited.headers["Retry-After"]) > 0


async def test_resend_rate_limit_per_ip(client, sent_emails):
    for i in range(10):
        response = await client.post(
            RESEND_URL, json={"email": f"someone{i}@example.com"}
        )
        assert response.status_code == 200
    limited = await client.post(
        RESEND_URL, json={"email": "someone10@example.com"}
    )
    assert limited.status_code == 429
    assert limited.json()["error"]["code"] == "RATE_LIMITED"
