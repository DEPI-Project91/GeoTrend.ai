"""Shared test fixtures: isolated SQLite test DB, fake Redis, captured emails."""

import os

os.environ["SECRET_KEY"] = "test-secret-key-for-unit-and-integration-tests"
os.environ["ENV"] = "production"
os.environ["DATABASE_URL"] = "sqlite+aiosqlite://"
os.environ["REDIS_URL"] = "redis://localhost:6379/15"
os.environ["EMAIL_PROVIDER"] = "console"
os.environ["COOKIE_SECURE"] = "false"
os.environ["FRONTEND_URL"] = "http://localhost:3000"
os.environ["CORS_ORIGINS"] = "http://localhost:3000"
os.environ["STORAGE_BACKEND"] = "local"
os.environ["KYC_ENCRYPTION_KEY"] = "00" * 32

import fakeredis.aioredis
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.redis import get_redis
from app.main import app
from app.modules.auth import models as auth_models  # noqa: F401
from app.modules.email import tasks as email_tasks
from app.modules.kyc import models as kyc_models  # noqa: F401
from app.modules.users import models as users_models  # noqa: F401


@pytest.fixture
async def engine():
    eng = create_async_engine(
        "sqlite+aiosqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    async with eng.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield eng
    await eng.dispose()


@pytest.fixture
async def session_factory(engine):
    return async_sessionmaker(engine, expire_on_commit=False)


@pytest.fixture
async def db_session(session_factory):
    async with session_factory() as session:
        yield session


@pytest.fixture
async def fake_redis():
    client = fakeredis.aioredis.FakeRedis(decode_responses=True)
    yield client
    await client.flushall()
    await client.aclose()


@pytest.fixture
def sent_emails(monkeypatch):
    calls = []

    def fake_enqueue(user_id, raw_token):
        calls.append((user_id, raw_token))

    monkeypatch.setattr(email_tasks, "enqueue_verification_email", fake_enqueue)
    return calls


@pytest.fixture
async def client(session_factory, fake_redis, sent_emails):
    async def override_get_db():
        async with session_factory() as session:
            yield session

    async def override_get_redis():
        return fake_redis

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_redis] = override_get_redis
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as ac:
        yield ac
    app.dependency_overrides.clear()
