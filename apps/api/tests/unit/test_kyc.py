"""Unit tests for KYC file sanitization and encrypted storage."""

import pytest

from app.core.config import settings
from app.modules.kyc.crypto import decrypt, encrypt
from app.modules.kyc.service import _strip_jpeg_exif, _strip_png_exif
from app.modules.kyc.storage import LocalStorage


def _segment(marker: int, payload: bytes) -> bytes:
    return bytes((0xFF, marker)) + (len(payload) + 2).to_bytes(2, "big") + payload


def _chunk(chunk_type: bytes, data: bytes) -> bytes:
    return len(data).to_bytes(4, "big") + chunk_type + data + b"\x00\x00\x00\x00"


def test_jpeg_exif_is_removed():
    jpeg = (
        b"\xff\xd8"
        + _segment(0xE0, b"JFIF\x00")
        + _segment(0xE1, b"Exif\x00\x00secret")
        + b"\xff\xda\x00\x08data"
        + b"\xff\xd9"
    )
    cleaned = _strip_jpeg_exif(jpeg)
    assert b"Exif" not in cleaned
    assert b"secret" not in cleaned
    assert b"JFIF" in cleaned
    assert cleaned.startswith(b"\xff\xd8")
    assert cleaned.endswith(b"\xff\xd9")


def test_png_exif_is_removed():
    png = (
        b"\x89PNG\r\n\x1a\n"
        + _chunk(b"IHDR", b"\x00" * 13)
        + _chunk(b"eXIf", b"Exif\x00\x00secret")
        + _chunk(b"IDAT", b"image")
        + _chunk(b"IEND", b"")
    )
    cleaned = _strip_png_exif(png)
    assert b"eXIf" not in cleaned
    assert b"secret" not in cleaned
    assert b"IHDR" in cleaned
    assert b"IDAT" in cleaned
    assert cleaned.endswith(b"IEND\x00\x00\x00\x00")


def test_encryption_roundtrip(monkeypatch):
    monkeypatch.setattr(settings, "KYC_ENCRYPTION_KEY", "11" * 32)
    plaintext = b"%PDF-1.7 document bytes"
    ciphertext = encrypt(plaintext)
    assert plaintext not in ciphertext
    assert decrypt(ciphertext) == plaintext


def test_local_storage_rejects_traversal(tmp_path):
    storage = LocalStorage(str(tmp_path / "private"))
    with pytest.raises(ValueError):
        storage.get("../secret")
