"""Security primitives: Argon2id password hashing, JWT access tokens, opaque tokens."""

import hashlib
import hmac
import secrets
import uuid
from datetime import timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from app.common.exceptions import UnauthorizedError, WeakPasswordError
from app.common.utils import sha256_hex, utcnow
from app.core.config import settings

_hasher = PasswordHasher()

JWT_ISSUER = "geeoai-api"
JWT_AUDIENCE = "geeoai-clients"

COMMON_PASSWORDS = {
    "password1", "password123", "passw0rd", "p@ssw0rd", "welcome1", "letmein1",
    "admin123", "iloveyou1", "monkey123", "dragon123", "sunshine1", "princess1",
    "football1", "baseball1", "superman1", "qwerty123", "qwer1234", "asdf1234",
    "zxcv1234", "abcd1234", "abc12345", "hello123", "test1234", "changeme1",
    "trustno1", "starwars1", "whatever1", "secret123", "12345678", "123456789",
    "1234567890", "qwertyuiop", "winter2024", "summer2024", "spring2024",
    "autumn2024", "winter2025", "summer2025", "password!", "computer1",
}

DUMMY_PASSWORD_HASH = _hasher.hash("dummy-timing-equalization-password")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def needs_rehash(password_hash: str) -> bool:
    try:
        return _hasher.check_needs_rehash(password_hash)
    except InvalidHashError:
        return True


def dummy_verify(password: str) -> None:
    """Equalize timing when the account does not exist."""
    verify_password(password, DUMMY_PASSWORD_HASH)


def validate_password_policy(password: str) -> None:
    if (
        len(password) < 8
        or not any(c.isupper() for c in password)
        or not any(c.islower() for c in password)
        or not any(c.isdigit() for c in password)
        or password.lower() in COMMON_PASSWORDS
    ):
        raise WeakPasswordError(
            "Password must be at least 8 characters and include an uppercase "
            "letter, a lowercase letter and a digit, and must not be a common password."
        )


def create_access_token(user_id: uuid.UUID) -> str:
    now = utcnow()
    payload = {
        "sub": str(user_id),
        "type": "access",
        "iss": JWT_ISSUER,
        "aud": JWT_AUDIENCE,
        "iat": now,
        "exp": now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm="HS256")


def decode_access_token(token: str) -> uuid.UUID:
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=["HS256"],
            issuer=JWT_ISSUER,
            audience=JWT_AUDIENCE,
            options={"require": ["exp", "iat", "sub", "iss", "aud"]},
        )
    except jwt.PyJWTError:
        raise UnauthorizedError("Invalid or expired access token.") from None
    if payload.get("type") != "access":
        raise UnauthorizedError("Invalid or expired access token.")
    try:
        return uuid.UUID(payload["sub"])
    except (KeyError, ValueError, TypeError):
        raise UnauthorizedError("Invalid or expired access token.") from None


def generate_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def generate_otp() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_otp(code: str) -> str:
    return hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        code.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def hash_token(token: str) -> str:
    return sha256_hex(token)
