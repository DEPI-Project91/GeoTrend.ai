"""Celery application instance."""

from celery import Celery

from app.core.config import settings

celery_app = Celery(
    "geeoai",
    broker=settings.celery_broker,
    backend=settings.celery_backend,
    include=["app.modules.email.tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone="UTC",
    enable_utc=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
)
