"""Integration tests: GET /api/v1/users/me."""

from tests.integration.helpers import (
    DEFAULT_EMAIL,
    ME_URL,
    login,
    registered_and_verified,
)


async def test_me_without_token(client):
    response = await client.get(ME_URL)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "NOT_AUTHENTICATED"


async def test_me_with_garbage_token(client):
    response = await client.get(ME_URL, headers={"Authorization": "Bearer garbage"})
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "NOT_AUTHENTICATED"


async def test_me_with_valid_token(client, sent_emails):
    await registered_and_verified(client, sent_emails)
    access_token = (await login(client)).json()["access_token"]
    response = await client.get(
        ME_URL, headers={"Authorization": f"Bearer {access_token}"}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["email"] == DEFAULT_EMAIL
    assert body["full_name"] == "Test User"
    assert body["kyc_status"] == "not_started"
    assert "id" in body
    assert "password_hash" not in body
