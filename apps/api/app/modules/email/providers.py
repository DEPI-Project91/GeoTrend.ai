"""Email provider abstraction: console (dev), SMTP and Resend."""

import logging
import smtplib
from abc import ABC, abstractmethod
from email.message import EmailMessage

import httpx

from app.common.utils import mask_email
from app.core.config import settings

logger = logging.getLogger(__name__)


class EmailProvider(ABC):
    @abstractmethod
    def send(
        self,
        *,
        to: str,
        subject: str,
        html: str,
        text: str,
        code: str | None = None,
    ) -> None:
        """Deliver an email. Must not log OTPs or full addresses."""


class ConsoleProvider(EmailProvider):
    def send(
        self,
        *,
        to: str,
        subject: str,
        html: str,
        text: str,
        code: str | None = None,
    ) -> None:
        if settings.ENV == "development" and code:
            logger.info(
                "console email provider: to=%s subject=%s code=%s",
                mask_email(to),
                subject,
                code,
            )
            return
        logger.info(
            "console email provider: to=%s subject=%s (body suppressed)",
            mask_email(to),
            subject,
        )


class SMTPProvider(EmailProvider):
    def send(
        self,
        *,
        to: str,
        subject: str,
        html: str,
        text: str,
        code: str | None = None,
    ) -> None:
        message = EmailMessage()
        message["From"] = settings.EMAIL_FROM
        message["To"] = to
        message["Subject"] = subject
        message.set_content(text)
        message.add_alternative(html, subtype="html")
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=30) as smtp:
            if settings.SMTP_USE_TLS:
                smtp.starttls()
            if settings.SMTP_USER:
                smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            smtp.send_message(message)
        logger.info("smtp email sent to %s", mask_email(to))


class ResendProvider(EmailProvider):
    def send(
        self,
        *,
        to: str,
        subject: str,
        html: str,
        text: str,
        code: str | None = None,
    ) -> None:
        response = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {settings.RESEND_API_KEY}"},
            json={
                "from": settings.EMAIL_FROM,
                "to": [to],
                "subject": subject,
                "html": html,
                "text": text,
            },
            timeout=30,
        )
        response.raise_for_status()
        logger.info("resend email sent to %s", mask_email(to))


def get_provider() -> EmailProvider:
    name = settings.EMAIL_PROVIDER.lower()
    if name == "console":
        return ConsoleProvider()
    if name == "smtp":
        return SMTPProvider()
    if name == "resend":
        return ResendProvider()
    raise ValueError(f"Unknown EMAIL_PROVIDER: {name}")
