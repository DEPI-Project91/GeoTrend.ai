"""Authentication data access layer."""

import uuid
from datetime import datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.utils import utcnow
from app.core.config import settings
from app.modules.auth.models import EmailOtp, RefreshToken


async def create_otp(
    session: AsyncSession, user_id: uuid.UUID, code_hash: str
) -> EmailOtp:
    otp = EmailOtp(
        user_id=user_id,
        code_hash=code_hash,
        expires_at=utcnow() + timedelta(minutes=settings.OTP_EXPIRE_MINUTES),
        attempts=0,
    )
    session.add(otp)
    await session.flush()
    return otp


async def get_latest_otp_for_user(
    session: AsyncSession, user_id: uuid.UUID
) -> EmailOtp | None:
    result = await session.execute(
        select(EmailOtp)
        .where(EmailOtp.user_id == user_id, EmailOtp.used_at.is_(None))
        .order_by(EmailOtp.created_at.desc(), EmailOtp.id.desc())
    )
    return result.scalars().first()


async def mark_otp_used(session: AsyncSession, otp_id: uuid.UUID) -> bool:
    result = await session.execute(
        update(EmailOtp)
        .where(
            EmailOtp.id == otp_id,
            EmailOtp.used_at.is_(None),
            EmailOtp.expires_at > utcnow(),
            EmailOtp.attempts < settings.OTP_MAX_ATTEMPTS,
        )
        .values(used_at=utcnow())
    )
    return result.rowcount == 1


async def record_failed_attempt(session: AsyncSession, otp: EmailOtp) -> str:
    result = await session.execute(
        update(EmailOtp)
        .where(
            EmailOtp.id == otp.id,
            EmailOtp.used_at.is_(None),
            EmailOtp.attempts < settings.OTP_MAX_ATTEMPTS,
        )
        .values(attempts=EmailOtp.attempts + 1)
    )
    if result.rowcount != 1:
        return "invalid"
    await session.refresh(otp)
    if otp.attempts >= settings.OTP_MAX_ATTEMPTS:
        await session.execute(
            update(EmailOtp)
            .where(EmailOtp.id == otp.id, EmailOtp.used_at.is_(None))
            .values(used_at=utcnow())
        )
        otp.used_at = utcnow()
        return "attempts_exceeded"
    return "invalid"


async def invalidate_unused_otps(session: AsyncSession, user_id: uuid.UUID) -> None:
    await session.execute(
        update(EmailOtp)
        .where(EmailOtp.user_id == user_id, EmailOtp.used_at.is_(None))
        .values(used_at=utcnow())
    )


async def create_refresh_token(
    session: AsyncSession,
    user_id: uuid.UUID,
    token_hash: str,
    *,
    user_agent: str | None,
    ip: str | None,
) -> RefreshToken:
    token = RefreshToken(
        user_id=user_id,
        token_hash=token_hash,
        expires_at=utcnow() + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        user_agent=user_agent[:512] if user_agent else None,
        ip=ip,
    )
    session.add(token)
    await session.flush()
    return token


async def get_refresh_token_by_hash(
    session: AsyncSession, token_hash: str
) -> RefreshToken | None:
    result = await session.execute(
        select(RefreshToken).where(RefreshToken.token_hash == token_hash)
    )
    return result.scalar_one_or_none()


async def revoke_refresh_token(session: AsyncSession, token: RefreshToken) -> bool:
    """Atomically revoke a token; False if it was already revoked."""
    now = utcnow()
    result = await session.execute(
        update(RefreshToken)
        .where(RefreshToken.id == token.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    if result.rowcount == 1:
        token.revoked_at = now
        return True
    return False


async def revoke_all_refresh_tokens(
    session: AsyncSession, user_id: uuid.UUID
) -> None:
    await session.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )


def is_expired(expires_at: datetime) -> bool:
    return expires_at <= utcnow()
