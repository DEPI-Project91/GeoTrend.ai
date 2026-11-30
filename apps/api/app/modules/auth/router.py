"""Authentication HTTP routes."""

from fastapi import APIRouter, Depends, Request, Response
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.common.dependencies import (
    login_rate_limit,
    register_rate_limit,
    resend_rate_limit,
    verify_rate_limit,
)
from app.core.config import settings
from app.core.database import get_db
from app.core.redis import get_redis
from app.modules.auth import service
from app.modules.auth.schemas import (
    LoginRequest,
    LoginResponse,
    MessageResponse,
    RefreshResponse,
    RegisterRequest,
    ResendVerificationRequest,
    VerifyEmailRequest,
)
from app.modules.users.service import to_summary

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_refresh_cookie(response: Response, raw_token: str) -> None:
    response.set_cookie(
        key=settings.COOKIE_NAME,
        value=raw_token,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 3600,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        path=settings.COOKIE_PATH,
    )


def _clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        key=settings.COOKIE_NAME,
        path=settings.COOKIE_PATH,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
    )


@router.post(
    "/register",
    response_model=MessageResponse,
    status_code=201,
    dependencies=[Depends(register_rate_limit)],
)
async def register(
    body: RegisterRequest, session: AsyncSession = Depends(get_db)
) -> MessageResponse:
    message = await service.register(
        session,
        full_name=body.full_name,
        email=body.email,
        password=body.password,
        locale=body.locale,
    )
    return MessageResponse(message=message)


@router.post(
    "/verify-email",
    response_model=MessageResponse,
    dependencies=[Depends(verify_rate_limit)],
)
async def verify_email(
    body: VerifyEmailRequest, session: AsyncSession = Depends(get_db)
) -> MessageResponse:
    message = await service.verify_email(session, body.email, body.code)
    return MessageResponse(message=message)


@router.post(
    "/resend-verification",
    response_model=MessageResponse,
    dependencies=[Depends(resend_rate_limit)],
)
async def resend_verification(
    body: ResendVerificationRequest,
    session: AsyncSession = Depends(get_db),
    redis: Redis = Depends(get_redis),
) -> MessageResponse:
    message = await service.resend_verification(session, redis, body.email)
    return MessageResponse(message=message)


@router.post(
    "/login",
    response_model=LoginResponse,
    dependencies=[Depends(login_rate_limit)],
)
async def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    session: AsyncSession = Depends(get_db),
) -> LoginResponse:
    access_token, user, raw_refresh = await service.login(
        session,
        email=body.email,
        password=body.password,
        user_agent=request.headers.get("User-Agent"),
        ip=request.client.host if request.client else None,
    )
    _set_refresh_cookie(response, raw_refresh)
    return LoginResponse(access_token=access_token, user=to_summary(user))


@router.post("/refresh", response_model=RefreshResponse)
async def refresh(
    request: Request,
    response: Response,
    session: AsyncSession = Depends(get_db),
) -> RefreshResponse:
    access_token, raw_refresh = await service.refresh(
        session, request.cookies.get(settings.COOKIE_NAME)
    )
    _set_refresh_cookie(response, raw_refresh)
    return RefreshResponse(access_token=access_token)


@router.post("/logout", response_model=MessageResponse)
async def logout(
    request: Request,
    response: Response,
    session: AsyncSession = Depends(get_db),
) -> MessageResponse:
    message = await service.logout(
        session, request.cookies.get(settings.COOKIE_NAME)
    )
    _clear_refresh_cookie(response)
    return MessageResponse(message=message)
