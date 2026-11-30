"""Unit tests for email template rendering and provider selection."""

import logging

import pytest

from app.core.config import settings
from app.modules.email import service
from app.modules.email.providers import ConsoleProvider, ResendProvider, SMTPProvider
from app.modules.users.models import User


class CaptureProvider:
    def __init__(self):
        self.sent = []

    def send(self, *, to, subject, html, text, code=None):
        self.sent.append(
            {"to": to, "subject": subject, "html": html, "text": text, "code": code}
        )


def _user(locale: str) -> User:
    return User(
        full_name="Test User",
        email="user@example.com",
        password_hash="x",
        locale=locale,
    )


@pytest.mark.parametrize("locale", ["ar", "en"])
def test_verification_email_rendering(monkeypatch, locale):
    capture = CaptureProvider()
    monkeypatch.setattr(service, "get_provider", lambda: capture)
    service.send_verification_email(_user(locale), "123456")
    assert len(capture.sent) == 1
    email = capture.sent[0]
    assert email["code"] == "123456"
    assert "123456" in email["html"]
    assert "123456" in email["text"]
    assert "verify-email?token" not in email["html"]
    assert "verify-email?token" not in email["text"]
    assert "10" in email["html"] and "10" in email["text"]
    assert "Test User" in email["html"]
    if locale == "ar":
        assert 'dir="rtl"' in email["html"]
        assert "لا تشارك" in email["html"]
        assert "لا تشارك" in email["text"]
        assert email["subject"] == "تأكيد بريدك الإلكتروني"
    else:
        assert "Never share" in email["html"]
        assert "Never share" in email["text"]
        assert email["subject"] == "Verify your email address"


def test_unknown_locale_falls_back_to_english(monkeypatch):
    capture = CaptureProvider()
    monkeypatch.setattr(service, "get_provider", lambda: capture)
    service.send_verification_email(_user("fr"), "123456")
    assert capture.sent[0]["subject"] == "Verify your email address"


def test_provider_selection(monkeypatch):
    monkeypatch.setattr(settings, "EMAIL_PROVIDER", "console")
    assert isinstance(service.get_provider(), ConsoleProvider)
    monkeypatch.setattr(settings, "EMAIL_PROVIDER", "smtp")
    assert isinstance(service.get_provider(), SMTPProvider)
    monkeypatch.setattr(settings, "EMAIL_PROVIDER", "resend")
    assert isinstance(service.get_provider(), ResendProvider)
    monkeypatch.setattr(settings, "EMAIL_PROVIDER", "unknown")
    with pytest.raises(ValueError):
        service.get_provider()


def test_console_provider_logs_code_only_in_development(monkeypatch, caplog):
    monkeypatch.setattr(settings, "ENV", "production")
    with caplog.at_level(logging.INFO):
        ConsoleProvider().send(
            to="user@example.com",
            subject="Verify your email address",
            html="123456",
            text="123456",
            code="123456",
        )
    assert "123456" not in caplog.text
    caplog.clear()
    monkeypatch.setattr(settings, "ENV", "development")
    with caplog.at_level(logging.INFO):
        ConsoleProvider().send(
            to="user@example.com",
            subject="Verify your email address",
            html="123456",
            text="123456",
            code="123456",
        )
    assert "123456" in caplog.text
    assert "user@example.com" not in caplog.text
