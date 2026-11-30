"""Unit tests for startup secret-key validation."""

import pytest

from app.core.config import ensure_secret_key_strength


def test_placeholder_secret_rejected():
    with pytest.raises(RuntimeError):
        ensure_secret_key_strength("change-me-to-a-long-random-string")


def test_short_secret_rejected():
    with pytest.raises(RuntimeError):
        ensure_secret_key_strength("too-short")


def test_strong_secret_accepted():
    ensure_secret_key_strength("a" * 32)
    ensure_secret_key_strength("x9Kp2mQ7vR4wZ8nL3jH6tY1cB5dF0gS2")
