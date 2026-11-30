"""KYC HTTP routes."""

import uuid

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from fastapi.responses import StreamingResponse
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.dependencies import get_admin_user, get_verified_user
from app.core.database import get_db
from app.core.redis import get_redis
from app.modules.kyc import service
from app.modules.kyc.service import CONSENT_VERSION
from app.modules.kyc.models import DocumentType
from app.modules.kyc.schemas import (
    ConsentRequest,
    ConsentResponse,
    DecisionRequest,
    DecisionResponse,
    DocumentUploadResponse,
    KycStatusResponse,
    PendingDocument,
)
from app.modules.kyc.storage import Storage, get_storage
from app.modules.users.models import User

router = APIRouter(prefix="/kyc", tags=["kyc"])
admin_router = APIRouter(prefix="/admin/kyc", tags=["admin"])


def _client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


@router.post("/consent", response_model=ConsentResponse)
async def record_consent(
    request: Request,
    body: ConsentRequest | None = None,
    user: User = Depends(get_verified_user),
    session: AsyncSession = Depends(get_db),
) -> ConsentResponse:
    version = body.version if body is not None else CONSENT_VERSION
    consent = await service.record_consent(session, user.id, version, _client_ip(request))
    return ConsentResponse(
        type=consent.type,
        version=consent.version,
        accepted_at=consent.accepted_at,
    )


@router.post("/documents", response_model=DocumentUploadResponse, status_code=201)
async def upload_document(
    doc_type: DocumentType = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(get_verified_user),
    redis: Redis = Depends(get_redis),
    session: AsyncSession = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> DocumentUploadResponse:
    await service.enforce_upload_limit(redis, user.id)
    document = await service.upload_document(
        session,
        user,
        doc_type=doc_type,
        upload=file,
        storage=storage,
    )
    return DocumentUploadResponse(
        id=document.id,
        doc_type=document.doc_type,
        status=document.status,
        created_at=document.created_at,
    )


@router.get("/status", response_model=KycStatusResponse)
async def status(
    user: User = Depends(get_verified_user),
    session: AsyncSession = Depends(get_db),
) -> KycStatusResponse:
    return KycStatusResponse(**await service.get_status(session, user))


@admin_router.get("/pending", response_model=list[PendingDocument])
async def pending(
    admin: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_db),
) -> list[PendingDocument]:
    documents = await service.get_pending_documents(session)
    return [
        PendingDocument(
            id=document.id,
            user_id=document.user_id,
            doc_type=document.doc_type,
            original_filename=document.original_filename,
            status=document.status,
            created_at=document.created_at,
        )
        for document in documents
    ]


@admin_router.get("/{document_id}/file")
async def download_document(
    document_id: uuid.UUID,
    request: Request,
    admin: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_db),
    storage: Storage = Depends(get_storage),
) -> StreamingResponse:
    plaintext, mime_type, filename = await service.read_document_for_review(
        session,
        document_id,
        admin,
        ip=_client_ip(request),
        storage=storage,
    )
    return StreamingResponse(
        iter([plaintext]),
        media_type=mime_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@admin_router.post("/{user_id}/decision", response_model=DecisionResponse)
async def decide(
    user_id: uuid.UUID,
    body: DecisionRequest,
    admin: User = Depends(get_admin_user),
    session: AsyncSession = Depends(get_db),
) -> DecisionResponse:
    result = await service.decide(
        session,
        user_id,
        decision=body.decision,
        reason=body.reason,
        admin=admin,
    )
    return DecisionResponse(**result)
