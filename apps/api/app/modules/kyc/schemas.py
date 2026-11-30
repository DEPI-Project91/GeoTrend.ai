"""KYC request and response schemas."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.modules.kyc.models import DocumentStatus, DocumentType
from app.modules.users.models import KycStatus


class ConsentRequest(BaseModel):
    version: str = Field(default="1.0", min_length=1, max_length=32)


class ConsentResponse(BaseModel):
    type: str
    version: str
    accepted_at: datetime


class DocumentUploadResponse(BaseModel):
    id: uuid.UUID
    doc_type: DocumentType
    status: DocumentStatus
    created_at: datetime


class UploadedDocument(BaseModel):
    doc_type: DocumentType
    status: DocumentStatus
    created_at: datetime
    rejection_reason: str | None = None


class KycStatusResponse(BaseModel):
    kyc_status: KycStatus
    documents: list[UploadedDocument]
    rejection_reason: str | None = None


class PendingDocument(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    doc_type: DocumentType
    original_filename: str
    status: DocumentStatus
    created_at: datetime


class DecisionRequest(BaseModel):
    decision: Literal["approve", "reject"]
    reason: str | None = Field(default=None, max_length=500)


class DecisionResponse(BaseModel):
    kyc_status: KycStatus
    reviewed_documents: int
