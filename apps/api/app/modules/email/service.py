"""Email delivery service: template rendering + provider dispatch."""

from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape

from app.core.config import settings
from app.modules.email.providers import get_provider
from app.modules.users.models import User

TEMPLATES_DIR = Path(__file__).parent / "templates"

_env = Environment(
    loader=FileSystemLoader(str(TEMPLATES_DIR)),
    autoescape=select_autoescape(["html", "xml"]),
)

SUBJECTS = {
    "ar": "تأكيد بريدك الإلكتروني",
    "en": "Verify your email address",
}


def _locale(user: User) -> str:
    return user.locale if user.locale in SUBJECTS else "en"


def send_verification_email(user: User, code: str) -> None:
    locale = _locale(user)
    context = {
        "full_name": user.full_name,
        "code": code,
        "expires_minutes": settings.OTP_EXPIRE_MINUTES,
    }
    html = _env.get_template(f"verification.{locale}.html.j2").render(**context)
    text = _env.get_template(f"verification.{locale}.txt.j2").render(**context)
    get_provider().send(
        to=user.email,
        subject=SUBJECTS[locale],
        html=html,
        text=text,
        code=code,
    )
