"""Integration tests for simplified KYC upload, consent and admin review."""

import uuid

import pytest
from sqlalchemy import select

from app.core.config import settings
from app.core.security import create_access_token, hash_password
from app.modules.kyc.crypto import decrypt
from app.modules.kyc.models import AuditLog, DocumentStatus, KycDocument, UserConsent
from app.modules.kyc.storage import LocalStorage
from app.modules.users.models import KycStatus, User, UserRole
from app.modules.users.repository import create_user
from tests.integration.helpers import LOGIN_URL


def _chunk(chunk_type: bytes, data: bytes) -> bytes:
    return (
        len(data).to_bytes(4, "big")
        + chunk_type
        + data
        + b"\x00\x00\x00\x00"
    )


def _png_bytes(exif: bool = False) -> bytes:
    chunks = [_chunk(b"IHDR", b"\x00" * 13), _chunk(b"IDAT", b"")]
    if exif:
        chunks.insert(1, _chunk(b"eXIf", b"Exif\x00\x00secret"))
    chunks.append(_chunk(b"IEND", b""))
    return b"\x89PNG\r\n\x1a\n" + b"".join(chunks)


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def kyc_storage(tmp_path, monkeypatch):
    path = tmp_path / "private-kyc"
    monkeypatch.setattr(settings, "KYC_LOCAL_STORAGE_PATH", str(path))
    return LocalStorage(str(path))


async def _user(
    session,
    *,
    role: UserRole = UserRole.user,
    verified: bool = True,
) -> User:
    email = f"kyc-{uuid.uuid4()}@example.com"
    user = await create_user(
        session,
        full_name="KYC User",
        email=email,
        password_hash=hash_password("Str0ngPass!"),
    )
    user.is_email_verified = verified
    user.role = role
    await session.commit()
    return user


async def _token(client, user: User) -> str:
    response = await client.post(
        LOGIN_URL, json={"email": user.email, "password": "Str0ngPass!"}
    )
    assert response.status_code == 200
    return response.json()["access_token"]


async def _consent(client, token: str) -> None:
    response = await client.post("/api/v1/kyc/consent", headers=_auth(token))
    assert response.status_code == 200
    assert response.json()["type"] == "kyc_data_processing"


async def _upload(client, token: str, *, filename="id.png", content=b"", mime="image/png", doc_type="national_id_front"):
    return await client.post(
        "/api/v1/kyc/documents",
        headers=_auth(token),
        data={"doc_type": doc_type},
        files={"file": (filename, content, mime)},
    )


async def test_upload_success(client, db_session, kyc_storage):
    user = await _user(db_session)
    token = await _token(client, user)
    await _consent(client, token)
    original = _png_bytes()
    response = await _upload(client, token, content=original)
    assert response.status_code == 201
    body = response.json()
    assert body["doc_type"] == "national_id_front"
    assert body["status"] == "pending"
    document = (
        await db_session.execute(
            select(KycDocument).where(KycDocument.id == uuid.UUID(body["id"]))
        )
    ).scalar_one()
    assert document.user_id == user.id
    assert document.mime_type == "image/png"
    assert document.sha256
    assert "id.png" not in document.storage_key
    stored = kyc_storage.get(document.storage_key)
    assert stored != original
    assert decrypt(stored) == original
    await db_session.refresh(user)
    assert user.kyc_status == KycStatus.pending
    status = await client.get("/api/v1/kyc/status", headers=_auth(token))
    assert status.status_code == 200
    assert status.json()["kyc_status"] == "pending"
    assert len(status.json()["documents"]) == 1
    assert "storage_key" not in status.text
    assert "url" not in status.text.lower()


async def test_upload_wrong_file_type(client, db_session, kyc_storage):
    user = await _user(db_session)
    token = await _token(client, user)
    await _consent(client, token)
    response = await _upload(client, token, content=b"not an image")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_FILE_TYPE"
    documents = (await db_session.execute(select(KycDocument))).scalars().all()
    assert documents == []


async def test_upload_spoofed_extension(client, db_session, kyc_storage):
    user = await _user(db_session)
    token = await _token(client, user)
    await _consent(client, token)
    response = await _upload(client, token, content=b"%PDF-1.7 not really a pdf")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_FILE_TYPE"
    documents = (await db_session.execute(select(KycDocument))).scalars().all()
    assert documents == []


async def test_upload_oversize(client, db_session, kyc_storage):
    user = await _user(db_session)
    token = await _token(client, user)
    await _consent(client, token)
    oversized = b"\x89PNG\r\n\x1a\n" + b"x" * (5 * 1024 * 1024)
    response = await _upload(client, token, content=oversized)
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "FILE_TOO_LARGE"
    documents = (await db_session.execute(select(KycDocument))).scalars().all()
    assert documents == []


async def test_upload_without_consent(client, db_session, kyc_storage):
    user = await _user(db_session)
    token = await _token(client, user)
    response = await _upload(client, token, content=_png_bytes())
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "KYC_CONSENT_REQUIRED"
    consents = (await db_session.execute(select(UserConsent))).scalars().all()
    assert consents == []


async def test_upload_by_unverified_email(client, db_session, kyc_storage):
    user = await _user(db_session, verified=False)
    token = create_access_token(user.id)
    response = await _upload(client, token, content=_png_bytes())
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "EMAIL_NOT_VERIFIED"


async def test_user_cannot_access_kyc_file(client, db_session, kyc_storage):
    user = await _user(db_session)
    token = await _token(client, user)
    await _consent(client, token)
    uploaded = await _upload(client, token, content=_png_bytes())
    assert uploaded.status_code == 201
    document_id = uploaded.json()["id"]

    other_user = await _user(db_session, role=UserRole.admin)
    other_token = await _token(client, other_user)
    as_user = await client.get(
        f"/api/v1/admin/kyc/{document_id}/file", headers=_auth(token)
    )
    assert as_user.status_code == 403
    assert as_user.json()["error"]["code"] == "FORBIDDEN"
    personal_route = await client.get(
        f"/api/v1/kyc/documents/{document_id}/file", headers=_auth(token)
    )
    assert personal_route.status_code == 404
    as_other_admin = await client.get(
        f"/api/v1/admin/kyc/{document_id}/file", headers=_auth(other_token)
    )
    assert as_other_admin.status_code == 200


async def test_admin_decision_updates_status(client, db_session, kyc_storage):
    user = await _user(db_session)
    token = await _token(client, user)
    await _consent(client, token)
    uploaded = await _upload(client, token, content=_png_bytes())
    assert uploaded.status_code == 201
    admin = await _user(db_session, role=UserRole.admin)
    admin_token = await _token(client, admin)
    pending = await client.get(
        "/api/v1/admin/kyc/pending", headers=_auth(admin_token)
    )
    assert pending.status_code == 200
    assert any(item["id"] == uploaded.json()["id"] for item in pending.json())
    decision = await client.post(
        f"/api/v1/admin/kyc/{user.id}/decision",
        headers=_auth(admin_token),
        json={"decision": "approve"},
    )
    assert decision.status_code == 200
    assert decision.json()["kyc_status"] == "verified"
    await db_session.refresh(user)
    assert user.kyc_status == KycStatus.verified
    document = (
        await db_session.execute(
            select(KycDocument).where(
                KycDocument.id == uuid.UUID(uploaded.json()["id"])
            )
        )
    ).scalar_one()
    assert document.status == DocumentStatus.approved
    assert document.reviewed_by == admin.id
    assert document.reviewed_at is not None


async def test_admin_reject_decision_sets_reason(client, db_session, kyc_storage):
    user = await _user(db_session)
    token = await _token(client, user)
    await _consent(client, token)
    uploaded = await _upload(client, token, content=_png_bytes())
    assert uploaded.status_code == 201
    admin = await _user(db_session, role=UserRole.admin)
    admin_token = await _token(client, admin)
    decision = await client.post(
        f"/api/v1/admin/kyc/{user.id}/decision",
        headers=_auth(admin_token),
        json={"decision": "reject", "reason": "Unclear document"},
    )
    assert decision.status_code == 200
    assert decision.json()["kyc_status"] == "rejected"
    status = await client.get("/api/v1/kyc/status", headers=_auth(token))
    assert status.json()["rejection_reason"] == "Unclear document"
    assert status.json()["kyc_status"] == "rejected"


async def test_admin_file_access_writes_audit_log(
    client, db_session, kyc_storage, caplog
):
    user = await _user(db_session)
    token = await _token(client, user)
    await _consent(client, token)
    original = _png_bytes()
    uploaded = await _upload(client, token, content=original)
    assert uploaded.status_code == 201
    admin = await _user(db_session, role=UserRole.admin)
    admin_token = await _token(client, admin)
    with caplog.at_level("INFO"):
        response = await client.get(
            f"/api/v1/admin/kyc/{uploaded.json()['id']}/file",
            headers=_auth(admin_token),
        )
    assert response.status_code == 200
    assert response.content == original
    assert response.headers["content-type"] == "image/png"
    audit = (await db_session.execute(select(AuditLog))).scalar_one()
    assert audit.action == "kyc_document_download"
    assert audit.admin_id == admin.id
    assert audit.document_id == uuid.UUID(uploaded.json()["id"])
    assert user.email not in caplog.text
    assert original.hex() not in caplog.text
