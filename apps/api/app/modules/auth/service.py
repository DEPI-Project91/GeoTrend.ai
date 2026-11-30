"""Authentication business logic."""

import hmac
import logging

from redis.asyncio import Redis
from redis.exceptions import RedisError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.exceptions import (
    EmailNotVerifiedError,
    ExpiredOtpError,
    InvalidCredentialsError,
    InvalidOtpError,
    InvalidRefreshTokenError,
    OtpAttemptsExceededError,
    ServiceUnavailableError,
)
from app.common.utils import mask_email, normalize_email, sha256_hex
from app.core import security
from app.core.config import settings
from app.modules.auth import repository
from app.modules.email import tasks as email_tasks
from app.modules.users import repository as users_repository
from app.modules.users.models import User

logger = logging.getLogger(__name__)

REGISTER_MESSAGE = (
    "If this email address is valid, a verification code has been sent. "
    "Please check your inbox."
)
RESEND_MESSAGE = (
    "If an unverified account exists for this email address, "
    "a new verification code has been sent."
)
VERIFY_MESSAGE = "Email address verified successfully."
LOGOUT_MESSAGE = "Logged out successfully."
RESEND_MAX_PER_HOUR = 3


def _enqueue_verification_email(user_id, code: str) -> None:
    try:
        email_tasks.enqueue_verification_email(user_id, code)
    except Exception:
        logger.exception("failed to enqueue verification email for user %s", user_id)


async def _resend_allowed(redis: Redis, email: str) -> bool:
    email_hash = sha256_hex(email)
    cooldown_key = f"otp:resend:cooldown:{email_hash}"
    hour_key = f"otp:resend:hour:{email_hash}"
    try:
        if await redis.exists(cooldown_key):
            return False
        async with redis.pipeline(transaction=True) as pipe:
            pipe.incr(hour_key)
            pipe.expire(hour_key, 3600)
            count, _ = await pipe.execute()
        if count > RESEND_MAX_PER_HOUR:
            return False
        acquired = await redis.set(
            cooldown_key,
            "1",
            ex=settings.OTP_RESEND_COOLDOWN_SECONDS,
            nx=True,
        )
        return bool(acquired)
    except RedisError:
        raise ServiceUnavailableError() from None


async def register(
    session: AsyncSession,
    *,
    full_name: str,
    email: str,
    password: str,
    locale: str = "ar",
) -> str:
    security.validate_password_policy(password)
    email = normalize_email(email)
    existing = await users_repository.get_user_by_email(session, email)
    if existing is not None:
        logger.info("register attempted for existing account %s", mask_email(email))
        return REGISTER_MESSAGE
    try:
        user = await users_repository.create_user(
            session,
            full_name=full_name,
            email=email,
            password_hash=security.hash_password(password),
            locale=locale,
        )
        code = security.generate_otp()
        await repository.create_otp(session, user.id, security.hash_otp(code))
        await session.commit()
    except IntegrityError:
        await session.rollback()
        return REGISTER_MESSAGE
    _enqueue_verification_email(user.id, code)
    return REGISTER_MESSAGE


async def verify_email(session: AsyncSession, email: str, code: str) -> str:
    email = normalize_email(email)
    user = await users_repository.get_user_by_email(session, email)
    if user is None:
        raise InvalidOtpError()
    otp = await repository.get_latest_otp_for_user(session, user.id)
    if otp is None:
        raise InvalidOtpError()
    if repository.is_expired(otp.expires_at):
        raise ExpiredOtpError()
    if not hmac.compare_digest(security.hash_otp(code), otp.code_hash):
        outcome = await repository.record_failed_attempt(session, otp)
        await session.commit()
        if outcome == "attempts_exceeded":
            raise OtpAttemptsExceededError()
        raise InvalidOtpError()
    if not await repository.mark_otp_used(session, otp.id):
        raise InvalidOtpError()
    user.is_email_verified = True
    await session.commit()
    return VERIFY_MESSAGE


async def resend_verification(
    session: AsyncSession, redis: Redis, email: str
) -> str:
    email = normalize_email(email)
    user = await users_repository.get_user_by_email(session, email)
    if user is not None and user.is_active and not user.is_email_verified:
        if not await _resend_allowed(redis, email):
            return RESEND_MESSAGE
        await repository.invalidate_unused_otps(session, user.id)
        code = security.generate_otp()
        await repository.create_otp(session, user.id, security.hash_otp(code))
        await session.commit()
        _enqueue_verification_email(user.id, code)
    return RESEND_MESSAGE


async def login(
    session: AsyncSession,
    *,
    email: str,
    password: str,
    user_agent: str | None,
    ip: str | None,
) -> tuple[str, User, str]:
    email = normalize_email(email)
    user = await users_repository.get_user_by_email(session, email)
    if user is None:
        security.dummy_verify(password)
        raise InvalidCredentialsError()
    if not security.verify_password(password, user.password_hash):
        raise InvalidCredentialsError()
    if not user.is_email_verified:
        raise EmailNotVerifiedError()
    if not user.is_active:
        raise InvalidCredentialsError()
    if security.needs_rehash(user.password_hash):
        user.password_hash = security.hash_password(password)
    raw_refresh = security.generate_refresh_token()
    await repository.create_refresh_token(
        session,
        user.id,
        security.hash_token(raw_refresh),
        user_agent=user_agent,
        ip=ip,
    )
    await session.commit()
    return security.create_access_token(user.id), user, raw_refresh


async def refresh(session: AsyncSession, raw_token: str | None) -> tuple[str, str]:
    if not raw_token:
        raise InvalidRefreshTokenError()
    token = await repository.get_refresh_token_by_hash(
        session, security.hash_token(raw_token)
    )
    if token is None:
        raise InvalidRefreshTokenError()
    if token.revoked_at is not None:
        await repository.revoke_all_refresh_tokens(session, token.user_id)
        await session.commit()
        logger.warning("refresh token reuse detected for user %s", token.user_id)
        raise InvalidRefreshTokenError()
    if repository.is_expired(token.expires_at):
        raise InvalidRefreshTokenError()
    user = await users_repository.get_user_by_id(session, token.user_id)
    if user is None or not user.is_active:
        raise InvalidRefreshTokenError()
    if not await repository.revoke_refresh_token(session, token):
        await repository.revoke_all_refresh_tokens(session, token.user_id)
        await session.commit()
        logger.warning("refresh token reuse detected for user %s", token.user_id)
        raise InvalidRefreshTokenError()
    new_raw = security.generate_refresh_token()
    await repository.create_refresh_token(
        session,
        user.id,
        security.hash_token(new_raw),
        user_agent=token.user_agent,
        ip=token.ip,
    )
    await session.commit()
    return security.create_access_token(user.id), new_raw


async def logout(session: AsyncSession, raw_token: str | None) -> str:
    if raw_token:
        token = await repository.get_refresh_token_by_hash(
            session, security.hash_token(raw_token)
        )
        if token is not None:
            await repository.revoke_refresh_token(session, token)
            await session.commit()
    return LOGOUT_MESSAGE
