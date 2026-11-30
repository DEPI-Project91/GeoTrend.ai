"""Celery tasks for email delivery."""

import asyncio
import logging
import uuid

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import settings
from app.modules.email.service import send_verification_email as deliver_email
from app.modules.users.repository import get_user_by_id
from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)


async def _send(user_id: str, code: str) -> None:
    engine = create_async_engine(settings.DATABASE_URL, poolclass=NullPool)
    try:
        session_factory = async_sessionmaker(engine, expire_on_commit=False)
        async with session_factory() as session:
            user = await get_user_by_id(session, uuid.UUID(user_id))
            if user is None or not user.is_active:
                logger.warning("verification email skipped: user unavailable")
                return
            await asyncio.to_thread(deliver_email, user, code)
    finally:
        await engine.dispose()


@celery_app.task(
    name="app.modules.email.tasks.send_verification_email",
    bind=True,
    max_retries=3,
    default_retry_delay=30,
)
def send_verification_email(self, user_id: str, code: str) -> None:
    try:
        asyncio.run(_send(user_id, code))
    except Exception:
        logger.warning("verification email delivery failed, retrying")
        raise self.retry()


def enqueue_verification_email(user_id: uuid.UUID, code: str) -> None:
    send_verification_email.delay(str(user_id), code)
