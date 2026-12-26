"""A test database of their own for tests that need PostgreSQL."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from sqlalchemy import text
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine, create_async_engine

from src.core.config import PROJECT_ROOT, settings
from src.core.database_url import (
    normalize_asyncpg_connect_args,
    validate_test_database_url,
)
from src.infrastructure.database.model_registry import Base


@asynccontextmanager
async def isolated_database() -> AsyncIterator[AsyncEngine]:
    """Create all tables in the test database, and drop them again at the end."""
    load_dotenv(PROJECT_ROOT / ".env")
    test_engine = create_isolated_engine(
        settings.test_database_url.get_secret_value()
        if settings.test_database_url is not None
        else None,
        settings.database_url.get_secret_value(),
    )
    lock_connection: AsyncConnection | None = None
    lock_acquired = False
    try:
        lock_connection = await test_engine.connect()
        await lock_connection.execute(
            text("SELECT pg_advisory_lock(:lock_id)"),
            {"lock_id": 0x435542494C414E44},
        )
        await lock_connection.commit()
        lock_acquired = True
        async with test_engine.begin() as connection:
            await connection.run_sync(Base.metadata.drop_all)
            await connection.execute(text("DROP TABLE IF EXISTS alembic_version"))
            await connection.run_sync(Base.metadata.create_all)
        yield test_engine
    finally:
        try:
            if lock_acquired:
                try:
                    async with test_engine.begin() as connection:
                        await connection.run_sync(Base.metadata.drop_all)
                        await connection.execute(
                            text("DROP TABLE IF EXISTS alembic_version")
                        )
                finally:
                    if lock_connection is not None:
                        await lock_connection.execute(
                            text("SELECT pg_advisory_unlock(:lock_id)"),
                            {"lock_id": 0x435542494C414E44},
                        )
                        await lock_connection.commit()
        finally:
            try:
                if lock_connection is not None:
                    await lock_connection.close()
            finally:
                await test_engine.dispose()


def checked_database_url(value: str | None, application_database_url: str) -> URL:
    if not value:
        raise RuntimeError(
            "TEST_DATABASE_URL must point to a dedicated local test database."
        )

    try:
        return validate_test_database_url(value, application_database_url)
    except ValueError as e:
        raise RuntimeError(str(e)) from e


def create_isolated_engine(
    value: str | None,
    application_database_url: str,
) -> AsyncEngine:
    test_url = checked_database_url(value, application_database_url)
    connect_args = normalize_asyncpg_connect_args(test_url)
    return create_async_engine(test_url.set(query={}), connect_args=connect_args)
