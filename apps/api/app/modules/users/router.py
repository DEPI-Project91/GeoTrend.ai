"""User HTTP routes."""

from fastapi import APIRouter, Depends

from app.common.dependencies import get_current_user
from app.modules.users.models import User
from app.modules.users.schemas import UserSummary
from app.modules.users.service import to_summary

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserSummary)
async def me(user: User = Depends(get_current_user)) -> UserSummary:
    return to_summary(user)
