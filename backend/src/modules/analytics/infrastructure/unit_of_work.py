from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.analytics.application.unit_of_work import AnalyticsUnitOfWork
from src.modules.analytics.domain import DailyCountRepository
from src.modules.analytics.infrastructure.repositories import (
    SqlAlchemyDailyCountRepository,
)


class SqlAlchemyAnalyticsUnitOfWork:
    """Analytics repositories sharing one AsyncSession and its transaction."""

    counts: DailyCountRepository

    def __init__(self, session: AsyncSession) -> None:
        self.counts = SqlAlchemyDailyCountRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[AnalyticsUnitOfWork]:
        async with self._session.begin():
            yield self
