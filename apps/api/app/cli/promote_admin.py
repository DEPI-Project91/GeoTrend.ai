"""Promote an existing user to the admin role."""

import argparse
import asyncio

from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.common.utils import normalize_email
from app.core.config import settings
from app.modules.users.models import User, UserRole


async def promote(email: str) -> int:
    engine = create_async_engine(settings.DATABASE_URL)
    try:
        session_factory = async_sessionmaker(engine, expire_on_commit=False)
        async with session_factory() as session:
            user = (
                await session.execute(
                    select(User).where(User.email == normalize_email(email))
                )
            ).scalar_one_or_none()
            if user is None:
                print("User not found.")
                return 1
            if user.role == UserRole.admin:
                print("User is already an admin.")
                return 0
            user.role = UserRole.admin
            await session.commit()
            print("User promoted to admin.")
            return 0
    finally:
        await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description="Promote a user to admin.")
    parser.add_argument("email", help="Email address of an existing user")
    args = parser.parse_args()
    raise SystemExit(asyncio.run(promote(args.email)))


if __name__ == "__main__":
    main()
