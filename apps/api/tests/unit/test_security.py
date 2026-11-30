"""Unit tests for security primitives."""

import uuid

import jwt
import pytest
from argon2 import PasswordHasher

from app.common.exceptions import UnauthorizedError, WeakPasswordError
from app.common.utils import mask_email
from app.core import security
from app.core.config import settings


def test_hash_and_verify_roundtrip():
    hashed = security.hash_password("Str0ngPass!")
    assert hashed != "Str0ngPass!"
    assert hashed.startswith("$argon2id$")
    assert security.verify_password("Str0ngPass!", hashed) is True
    assert security.verify_password("WrongPass1", hashed) is False


def test_verify_invalid_hash_returns_false():
    assert security.verify_password("Str0ngPass!", "not-a-hash") is False


def test_needs_rehash():
    fresh = security.hash_password("Str0ngPass!")
    assert security.needs_rehash(fresh) is False
    weak_hasher = PasswordHasher(time_cost=1, memory_cost=8192)
    old = weak_hasher.hash("Str0ngPass!")
    assert security.needs_rehash(old) is True


@pytest.mark.parametrize(
    "password",
    ["Sh0rt", "alllowercase1", "ALLUPPERCASE1", "NoDigitsHere", "Password1", "password"],
)
def test_weak_passwords_rejected(password):
    with pytest.raises(WeakPasswordError):
        security.validate_password_policy(password)


def test_strong_password_accepted():
    security.validate_password_policy("C0rrect-Horse!")


def test_access_token_claims_and_roundtrip():
    user_id = uuid.uuid4()
    token = security.create_access_token(user_id)
    payload = jwt.decode(
        token,
        settings.SECRET_KEY,
        algorithms=["HS256"],
        issuer=security.JWT_ISSUER,
        audience=security.JWT_AUDIENCE,
    )
    assert payload["sub"] == str(user_id)
    assert payload["type"] == "access"
    assert payload["exp"] - payload["iat"] == settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    assert security.decode_access_token(token) == user_id


def test_token_without_exp_rejected():
    token = jwt.encode(
        {
            "sub": str(uuid.uuid4()),
            "type": "access",
            "iss": security.JWT_ISSUER,
            "aud": security.JWT_AUDIENCE,
        },
        settings.SECRET_KEY,
        algorithm="HS256",
    )
    with pytest.raises(UnauthorizedError):
        security.decode_access_token(token)


def test_token_with_wrong_audience_rejected():
    token = jwt.encode(
        {
            "sub": str(uuid.uuid4()),
            "type": "access",
            "iss": security.JWT_ISSUER,
            "aud": "someone-else",
            "exp": 9999999999,
        },
        settings.SECRET_KEY,
        algorithm="HS256",
    )
    with pytest.raises(UnauthorizedError):
        security.decode_access_token(token)


def test_token_with_wrong_issuer_rejected():
    token = jwt.encode(
        {
            "sub": str(uuid.uuid4()),
            "type": "access",
            "iss": "evil",
            "aud": security.JWT_AUDIENCE,
            "exp": 9999999999,
        },
        settings.SECRET_KEY,
        algorithm="HS256",
    )
    with pytest.raises(UnauthorizedError):
        security.decode_access_token(token)


def test_expired_access_token_rejected(monkeypatch):
    monkeypatch.setattr(settings, "ACCESS_TOKEN_EXPIRE_MINUTES", -1)
    token = security.create_access_token(uuid.uuid4())
    with pytest.raises(UnauthorizedError):
        security.decode_access_token(token)


def test_wrong_token_type_rejected():
    token = jwt.encode(
        {"sub": str(uuid.uuid4()), "type": "refresh"},
        settings.SECRET_KEY,
        algorithm="HS256",
    )
    with pytest.raises(UnauthorizedError):
        security.decode_access_token(token)


def test_tampered_token_rejected():
    token = security.create_access_token(uuid.uuid4())
    with pytest.raises(UnauthorizedError):
        security.decode_access_token(token + "x")


def test_opaque_tokens_unique_and_hashed():
    refresh = {security.generate_refresh_token() for _ in range(10)}
    assert len(refresh) == 10
    token = security.generate_refresh_token()
    hashed = security.hash_token(token)
    assert hashed == security.hash_token(token)
    assert len(hashed) == 64
    assert token not in hashed


def test_otp_is_six_digits_and_hmac_hashed():
    codes = {security.generate_otp() for _ in range(10)}
    assert len(codes) == 10
    assert all(len(code) == 6 and code.isdigit() for code in codes)
    code = security.generate_otp()
    hashed = security.hash_otp(code)
    assert hashed == security.hash_otp(code)
    assert len(hashed) == 64
    assert code not in hashed


def test_mask_email():
    assert mask_email("john.doe@example.com") == "j***@example.com"
    assert "john.doe" not in mask_email("john.doe@example.com")
