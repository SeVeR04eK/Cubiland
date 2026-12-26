"""The weekly competition against PostgreSQL."""

from collections.abc import AsyncIterator
from dataclasses import dataclass
from datetime import UTC, date, datetime

import pytest

from tests.integration.community.community_api import (
    CommunityApi,
    Sessions,
    community_api,
)
from tests.integration.isolated_database import isolated_database

pytestmark = pytest.mark.anyio

WEEK = date(2026, 12, 21)
TIMES = (12_000, 11_000, 14_000, 13_000, 15_000)


@dataclass
class SetClock:
    time: datetime = datetime(2026, 12, 26, 12, tzinfo=UTC)

    def now(self) -> datetime:
        return self.time


@pytest.fixture
async def api() -> AsyncIterator[CommunityApi]:
    # A database for each test, because everyone takes part in the same week.
    async with (
        isolated_database() as engine,
        community_api(Sessions.__value__(engine, expire_on_commit=False)) as client,
    ):
        yield client
