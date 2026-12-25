from collections.abc import AsyncIterator

import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from tests.integration.database.test_database import isolated_database


@pytest.fixture(scope="module")
async def isolated_session_factory() -> AsyncIterator[async_sessionmaker[AsyncSession]]:
    # Shared by the module, because creating all tables takes seconds. Every test
    # creates its own users, and all practice data belongs to one user.
    async with isolated_database() as engine:
        yield async_sessionmaker(engine, expire_on_commit=False)
