"""User request and response schemas."""

import uuid

from pydantic import BaseModel, ConfigDict

from app.modules.users.models import KycStatus


class UserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str
    email: str
    kyc_status: KycStatus
