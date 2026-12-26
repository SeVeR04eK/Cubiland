from collections.abc import AsyncIterator

import pytest
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from tests.integration.isolated_database import isolated_database


@pytest.fixture
async def isolated_engine() -> AsyncIterator[AsyncEngine]:
    async with isolated_database() as engine:
        yield engine


@pytest.fixture
def isolated_session_factory(
    isolated_engine: AsyncEngine,
) -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(
        isolated_engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )
