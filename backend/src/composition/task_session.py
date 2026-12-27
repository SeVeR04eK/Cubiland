"""A database session for the tasks of the worker."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession


@asynccontextmanager
async def task_session() -> AsyncIterator[AsyncSession]:
    # Imported lazily, as in the Celery tasks.
    from src.infrastructure.database.engine import SessionFactory, engine

    try:
        async with SessionFactory() as session:
            yield session
    finally:
        # The connections belong to the event loop of this run.
        await engine.dispose()
