"""Unit test for the admin promotion CLI."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.cli import promote_admin
from app.core.config import settings
from app.core.database import Base
from app.core.security import hash_password
from app.modules.auth.models import EmailOtp  # noqa: F401
from app.modules.kyc.models import AuditLog, KycDocument, UserConsent  # noqa: F401
from app.modules.users.models import User, UserRole


async def test_promote_user_to_admin(tmp_path, monkeypatch):
    url = f"sqlite+aiosqlite:///{tmp_path.joinpath('cli.db').as_posix()}"
    monkeypatch.setattr(settings, "DATABASE_URL", url)
    engine = create_async_engine(url)
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with factory() as session:
        user = User(
            full_name="CLI User",
            email="cli@example.com",
            password_hash=hash_password("Str0ngPass!"),
        )
        session.add(user)
        await session.commit()
        user_id = user.id
    await engine.dispose()

    assert await promote_admin.promote("CLI@Example.com") == 0

    verify_engine = create_async_engine(url)
    verify_factory = async_sessionmaker(verify_engine, expire_on_commit=False)
    async with verify_factory() as session:
        user = (
            await session.execute(select(User).where(User.id == user_id))
        ).scalar_one()
        assert user.role == UserRole.admin
    await verify_engine.dispose()
