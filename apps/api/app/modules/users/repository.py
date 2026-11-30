"""User data access layer."""

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.users.models import User


async def get_user_by_id(session: AsyncSession, user_id: uuid.UUID) -> User | None:
    return await session.get(User, user_id)


async def get_user_by_email(session: AsyncSession, email: str) -> User | None:
    result = await session.execute(select(User).where(User.email == email))
    return result.scalar_one_or_none()


async def create_user(
    session: AsyncSession,
    *,
    full_name: str,
    email: str,
    password_hash: str,
    locale: str = "ar",
) -> User:
    user = User(
        full_name=full_name,
        email=email,
        password_hash=password_hash,
        locale=locale,
    )
    session.add(user)
    await session.flush()
    return user
