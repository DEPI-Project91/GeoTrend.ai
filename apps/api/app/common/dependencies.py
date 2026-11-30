"""Shared FastAPI dependencies: current user and Redis rate limiting."""

from fastapi import Depends, Request
from redis.asyncio import Redis
from redis.exceptions import RedisError
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.exceptions import (
    EmailNotVerifiedError,
    ForbiddenError,
    RateLimitedError,
    ServiceUnavailableError,
    UnauthorizedError,
)
from app.common.utils import normalize_email, sha256_hex
from app.core.database import get_db
from app.core.redis import get_redis
from app.core.security import decode_access_token
from app.modules.users.models import User, UserRole
from app.modules.users.repository import get_user_by_id


async def get_current_user(
    request: Request, session: AsyncSession = Depends(get_db)
) -> User:
    scheme, _, token = request.headers.get("Authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise UnauthorizedError()
    user_id = decode_access_token(token.strip())
    user = await get_user_by_id(session, user_id)
    if user is None or not user.is_active:
        raise UnauthorizedError()
    return user


async def get_verified_user(user: User = Depends(get_current_user)) -> User:
    if not user.is_email_verified:
        raise EmailNotVerifiedError()
    return user


async def get_admin_user(user: User = Depends(get_current_user)) -> User:
    if user.role != UserRole.admin:
        raise ForbiddenError()
    return user


async def _enforce(redis: Redis, key: str, times: int, seconds: int) -> None:
    try:
        async with redis.pipeline(transaction=True) as pipe:
            pipe.incr(key)
            pipe.expire(key, seconds)
            count, _ = await pipe.execute()
        if count > times:
            ttl = await redis.ttl(key)
            raise RateLimitedError(retry_after=ttl if ttl and ttl > 0 else seconds)
    except RedisError:
        raise ServiceUnavailableError() from None


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


async def _body_email(request: Request) -> str | None:
    try:
        body = await request.json()
    except Exception:
        return None
    email = body.get("email") if isinstance(body, dict) else None
    return normalize_email(email) if isinstance(email, str) else None


async def register_rate_limit(
    request: Request, redis: Redis = Depends(get_redis)
) -> None:
    await _enforce(redis, f"rl:register:ip:{_client_ip(request)}", 5, 3600)


async def login_rate_limit(
    request: Request, redis: Redis = Depends(get_redis)
) -> None:
    email = await _body_email(request)
    email_key = sha256_hex(email) if email else "anonymous"
    await _enforce(
        redis, f"rl:login:{_client_ip(request)}:{email_key}", 5, 15 * 60
    )


async def resend_rate_limit(
    request: Request, redis: Redis = Depends(get_redis)
) -> None:
    email = await _body_email(request)
    if email:
        await _enforce(redis, f"rl:resend:email:{sha256_hex(email)}", 3, 3600)
    await _enforce(redis, f"rl:resend:ip:{_client_ip(request)}", 10, 3600)


async def verify_rate_limit(
    request: Request, redis: Redis = Depends(get_redis)
) -> None:
    await _enforce(redis, f"rl:verify:ip:{_client_ip(request)}", 20, 15 * 60)
