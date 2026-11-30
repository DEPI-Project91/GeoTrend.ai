"""KYC upload, consent, status and admin review business logic."""

import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import UploadFile
from redis.asyncio import Redis
from redis.exceptions import RedisError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.exceptions import (
    FileTooLargeError,
    InvalidDecisionError,
    InvalidDocumentTypeError,
    InvalidFileTypeError,
    KycAlreadyVerifiedError,
    KycConsentRequiredError,
    NotFoundError,
    RateLimitedError,
    ServiceUnavailableError,
)
from app.common.utils import sha256_hex
from app.core.config import settings
from app.modules.kyc import crypto
from app.modules.kyc.models import (
    AuditLog,
    DocumentStatus,
    DocumentType,
    KycDocument,
    UserConsent,
)
from app.modules.users.models import KycStatus, User

CONSENT_TYPE = "kyc_data_processing"
CONSENT_VERSION = "1.0"
MAX_DOCUMENT_SIZE = 5 * 1024 * 1024
MAX_UPLOADS_PER_DAY = 3
EXTENSION_MIME = {
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "png": "image/png",
    "pdf": "application/pdf",
}
MAGIC_EXTENSIONS = {
    b"\xff\xd8\xff": {"jpg", "jpeg"},
    b"\x89PNG\r\n\x1a\n": {"png"},
    b"%PDF-": {"pdf"},
}
JPEG_EOI = b"\xff\xd9"
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


async def enforce_upload_limit(redis: Redis, user_id: uuid.UUID) -> None:
    day = datetime.now(timezone.utc).strftime("%Y%m%d")
    key = f"kyc:uploads:{sha256_hex(str(user_id))}:{day}"
    try:
        async with redis.pipeline(transaction=True) as pipe:
            pipe.incr(key)
            pipe.expire(key, 86400)
            count, _ = await pipe.execute()
        if count > MAX_UPLOADS_PER_DAY:
            ttl = await redis.ttl(key)
            raise RateLimitedError(retry_after=ttl if ttl and ttl > 0 else 86400)
    except RedisError:
        raise ServiceUnavailableError() from None


def _detect_magic(data: bytes) -> set[str] | None:
    for magic, extensions in MAGIC_EXTENSIONS.items():
        if data.startswith(magic):
            return extensions
    return None


def _strip_jpeg_exif(data: bytes) -> bytes:
    output = bytearray(data[:2])
    offset = 2
    while offset + 1 < len(data):
        if data[offset] != 0xFF:
            raise InvalidFileTypeError()
        marker = data[offset + 1]
        offset += 2
        if marker == 0x01 or 0xD0 <= marker <= 0xD7:
            output.extend((0xFF, marker))
            continue
        if marker in (0xD9, 0xDA):
            output.extend(data[offset - 2 :])
            return bytes(output)
        if offset + 2 > len(data):
            raise InvalidFileTypeError()
        length = int.from_bytes(data[offset : offset + 2], "big")
        if length < 2 or offset + length > len(data):
            raise InvalidFileTypeError()
        segment = data[offset - 2 : offset + length]
        is_exif = marker == 0xE1 and segment[4:10] == b"Exif\x00\x00"
        if not is_exif:
            output.extend(segment)
        offset += length
    if data.endswith(JPEG_EOI) and not output.endswith(JPEG_EOI):
        output.extend(JPEG_EOI)
    return bytes(output)


def _strip_png_exif(data: bytes) -> bytes:
    output = bytearray(PNG_SIGNATURE)
    offset = len(PNG_SIGNATURE)
    while offset + 8 <= len(data):
        length = int.from_bytes(data[offset : offset + 4], "big")
        chunk_type = data[offset + 4 : offset + 8]
        chunk_end = offset + 12 + length
        if chunk_end > len(data):
            raise InvalidFileTypeError()
        if chunk_type != b"eXIf":
            output.extend(data[offset:chunk_end])
        offset = chunk_end
        if chunk_type == b"IEND":
            return bytes(output)
    raise InvalidFileTypeError()


def _validate_upload(
    filename: str | None, content_type: str | None, data: bytes
) -> tuple[str, str, str, bytes]:
    extension = Path(filename or "").suffix.lower().lstrip(".")
    if extension not in EXTENSION_MIME:
        raise InvalidDocumentTypeError()
    declared_mime = EXTENSION_MIME[extension]
    if content_type != declared_mime:
        raise InvalidFileTypeError()
    magic_extensions = _detect_magic(data)
    if magic_extensions is None or extension not in magic_extensions:
        raise InvalidFileTypeError()
    if data.startswith(JPEG_EOI[:1]):
        cleaned = _strip_jpeg_exif(data)
    elif data.startswith(PNG_SIGNATURE):
        cleaned = _strip_png_exif(data)
    else:
        cleaned = data
    safe_name = Path(filename or "").name[:512]
    safe_name = safe_name.replace("\r", "").replace("\n", "")
    return extension, declared_mime, safe_name, cleaned


async def get_consent(
    session: AsyncSession, user_id: uuid.UUID, version: str = CONSENT_VERSION
) -> UserConsent | None:
    result = await session.execute(
        select(UserConsent).where(
            UserConsent.user_id == user_id,
            UserConsent.type == CONSENT_TYPE,
            UserConsent.version == version,
        )
    )
    return result.scalar_one_or_none()


async def record_consent(
    session: AsyncSession, user_id: uuid.UUID, version: str, ip: str | None
) -> UserConsent:
    consent = await get_consent(session, user_id, version)
    if consent is not None:
        return consent
    consent = UserConsent(
        user_id=user_id,
        type=CONSENT_TYPE,
        version=version,
        ip=ip,
    )
    session.add(consent)
    await session.commit()
    return consent


async def upload_document(
    session: AsyncSession,
    user: User,
    *,
    doc_type: DocumentType,
    upload: UploadFile,
    storage,
) -> KycDocument:
    if await get_consent(session, user.id) is None:
        raise KycConsentRequiredError()
    if user.kyc_status == KycStatus.verified:
        raise KycAlreadyVerifiedError()
    data = await upload.read(MAX_DOCUMENT_SIZE + 1)
    if len(data) > MAX_DOCUMENT_SIZE:
        raise FileTooLargeError()
    extension, mime_type, filename, cleaned = _validate_upload(
        upload.filename, upload.content_type, data
    )
    storage_key = f"{uuid.uuid4().hex}.{extension}"
    storage.put(storage_key, crypto.encrypt(cleaned))
    document = KycDocument(
        user_id=user.id,
        doc_type=doc_type,
        storage_key=storage_key,
        original_filename=filename,
        mime_type=mime_type,
        size_bytes=len(cleaned),
        sha256=sha256_hex(cleaned),
        status=DocumentStatus.pending,
    )
    session.add(document)
    user.kyc_status = KycStatus.pending
    await session.commit()
    return document


async def get_status(session: AsyncSession, user: User) -> dict:
    result = await session.execute(
        select(KycDocument)
        .where(KycDocument.user_id == user.id)
        .order_by(KycDocument.created_at.desc(), KycDocument.id.desc())
    )
    documents = result.scalars().all()
    rejection_reason = next(
        (
            document.rejection_reason
            for document in documents
            if document.status == DocumentStatus.rejected
            and document.rejection_reason
        ),
        None,
    )
    return {
        "kyc_status": user.kyc_status,
        "documents": [
            {
                "doc_type": document.doc_type,
                "status": document.status,
                "created_at": document.created_at,
                "rejection_reason": document.rejection_reason,
            }
            for document in documents
        ],
        "rejection_reason": rejection_reason,
    }


async def get_pending_documents(session: AsyncSession) -> list[KycDocument]:
    result = await session.execute(
        select(KycDocument)
        .where(KycDocument.status == DocumentStatus.pending)
        .order_by(KycDocument.created_at.asc())
    )
    return result.scalars().all()


async def read_document_for_review(
    session: AsyncSession,
    document_id: uuid.UUID,
    admin: User,
    *,
    ip: str | None,
    storage,
) -> tuple[bytes, str, str]:
    document = (
        await session.execute(
            select(KycDocument).where(KycDocument.id == document_id)
        )
    ).scalar_one_or_none()
    if document is None:
        raise NotFoundError()
    session.add(
        AuditLog(
            admin_id=admin.id,
            user_id=document.user_id,
            document_id=document.id,
            action="kyc_document_download",
            ip=ip,
        )
    )
    await session.commit()
    plaintext = crypto.decrypt(storage.get(document.storage_key))
    filename = document.original_filename.replace('"', "").replace("\r", "").replace(
        "\n", ""
    )
    return plaintext, document.mime_type, filename


async def decide(
    session: AsyncSession,
    user_id: uuid.UUID,
    *,
    decision: str,
    reason: str | None,
    admin: User,
) -> dict:
    user = (
        await session.execute(select(User).where(User.id == user_id))
    ).scalar_one_or_none()
    if user is None:
        raise NotFoundError()
    if decision not in ("approve", "reject"):
        raise InvalidDecisionError()
    if decision == "reject" and not reason:
        raise InvalidDecisionError()
    result = await session.execute(
        select(KycDocument).where(
            KycDocument.user_id == user_id,
            KycDocument.status == DocumentStatus.pending,
        )
    )
    documents = result.scalars().all()
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    new_status = (
        DocumentStatus.approved if decision == "approve" else DocumentStatus.rejected
    )
    for document in documents:
        document.status = new_status
        document.rejection_reason = reason if decision == "reject" else None
        document.reviewed_at = now
        document.reviewed_by = admin.id
    user.kyc_status = KycStatus.verified if decision == "approve" else KycStatus.rejected
    await session.commit()
    return {
        "kyc_status": user.kyc_status,
        "reviewed_documents": len(documents),
    }
