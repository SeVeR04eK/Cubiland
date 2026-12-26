from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from sqlalchemy import Integer, PrimaryKeyConstraint, select, text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import Mapped, mapped_column

from src.core.config import settings
from src.infrastructure.database import session as session_module
from src.infrastructure.database.base import Base
from src.infrastructure.database.engine import SessionFactory, engine
from src.main import lifespan


class DatabaseTestRecord(Base):
    __tablename__ = "database_test_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    value: Mapped[int] = mapped_column(Integer, nullable=False)


class RecordingAsyncSession(AsyncSession):
    was_closed = False

    async def close(self) -> None:
        self.was_closed = True
        await super().close()


def test_application_engine_is_initialized_once_with_configured_pool() -> None:
    assert engine is SessionFactory.kw.get("bind")
    assert engine.dialect.name == "postgresql"
    assert engine.dialect.driver == "asyncpg"
    assert engine.pool.size() == settings.database_pool_size


@pytest.mark.anyio
async def test_application_lifespan_disposes_database_engine(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    dispose = AsyncMock()
    monkeypatch.setattr("src.main.engine", SimpleNamespace(dispose=dispose))
    # Disable Redis initialization for this test
    monkeypatch.setattr("src.core.config.settings.redis_url", None)

    async with lifespan(FastAPI()):
        pass

    dispose.assert_awaited_once_with()


@pytest.mark.anyio
async def test_database_connection_and_session_creation(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with isolated_session_factory() as session:
        result = await session.execute(text("SELECT 1"))
        scalar: int = result.scalar_one()

    assert scalar == 1


@pytest.mark.anyio
async def test_session_dependency_closes_and_rolls_back_without_committing(
    isolated_engine: AsyncEngine,
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    recording_factory: async_sessionmaker[RecordingAsyncSession] = async_sessionmaker(
        isolated_engine,
        class_=RecordingAsyncSession,
        expire_on_commit=False,
    )
    monkeypatch.setattr(session_module, "SessionFactory", recording_factory)

    dependency = session_module.get_session()
    session = await anext(dependency)
    session.add(DatabaseTestRecord(value=7))
    await session.flush()
    await dependency.aclose()

    assert isinstance(session, RecordingAsyncSession)
    assert session.was_closed
    async with isolated_session_factory() as verification_session:
        count = await verification_session.scalar(
            select(DatabaseTestRecord.id).limit(1)
        )
    assert count is None


@pytest.mark.anyio
async def test_successful_transaction_persists_changes(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(DatabaseTestRecord(value=11))

    async with isolated_session_factory() as verification_session:
        value = await verification_session.scalar(select(DatabaseTestRecord.value))
    assert value == 11


@pytest.mark.anyio
async def test_failed_transaction_rolls_back_changes(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with isolated_session_factory() as session:
        with pytest.raises(RuntimeError, match="rollback test"):
            async with session.begin():
                session.add(DatabaseTestRecord(value=13))
                raise RuntimeError("rollback test")

    async with isolated_session_factory() as verification_session:
        count = await verification_session.scalar(
            select(DatabaseTestRecord.id).limit(1)
        )
    assert count is None


@pytest.mark.anyio
async def test_uncommitted_changes_are_isolated_between_sessions(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with isolated_session_factory() as writer:
        writer.add(DatabaseTestRecord(value=17))
        await writer.flush()
        async with isolated_session_factory() as reader:
            count = await reader.scalar(select(DatabaseTestRecord.id).limit(1))

    assert count is None


def test_base_metadata_uses_stable_constraint_names() -> None:
    assert Base.metadata.naming_convention["pk"] == "pk_%(table_name)s"
    table = Base.metadata.tables["database_test_records"]
    primary_key = next(
        constraint
        for constraint in table.constraints
        if isinstance(constraint, PrimaryKeyConstraint)
    )
    assert primary_key.name == "pk_database_test_records"


def test_alembic_configuration_has_a_migration_directory() -> None:
    from alembic.config import Config
    from alembic.script import ScriptDirectory

    config = Config("alembic.ini")
    script = ScriptDirectory.from_config(config)

    assert script.dir.endswith("alembic")
    assert Path(script.versions).is_dir()
