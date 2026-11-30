"""User business logic."""

from app.modules.users.models import User
from app.modules.users.schemas import UserSummary


def to_summary(user: User) -> UserSummary:
    return UserSummary.model_validate(user)
