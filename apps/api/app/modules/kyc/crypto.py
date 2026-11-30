"""Application-level AES-256-GCM encryption for KYC documents."""

import secrets

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import settings


def _key() -> bytes:
    try:
        key = bytes.fromhex(settings.KYC_ENCRYPTION_KEY)
    except ValueError:
        raise RuntimeError(
            "KYC_ENCRYPTION_KEY must be 64 hex characters representing 32 bytes."
        ) from None
    if len(key) != 32:
        raise RuntimeError(
            "KYC_ENCRYPTION_KEY must be 64 hex characters representing 32 bytes."
        )
    return key


def encrypt(plaintext: bytes) -> bytes:
    nonce = secrets.token_bytes(12)
    return nonce + AESGCM(_key()).encrypt(nonce, plaintext, None)


def decrypt(blob: bytes) -> bytes:
    if len(blob) < 28:
        raise ValueError("Encrypted document is malformed.")
    return AESGCM(_key()).decrypt(blob[:12], blob[12:], None)
