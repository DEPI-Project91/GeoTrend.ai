"""Shared utility functions."""

import hashlib
from datetime import datetime, timezone


def utcnow() -> datetime:
    """Naive UTC timestamp (stored consistently across backends)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def normalize_email(email: str) -> str:
    return email.strip().lower()


def sha256_hex(value: str | bytes) -> str:
    if isinstance(value, str):
        value = value.encode("utf-8")
    return hashlib.sha256(value).hexdigest()


def mask_email(email: str) -> str:
    """Mask an email for safe logging (never log full addresses)."""
    local, _, domain = email.partition("@")
    if not domain:
        return "***"
    head = local[:1] if local else ""
    return f"{head}***@{domain}"
