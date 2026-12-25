from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.practice.application.unit_of_work import PracticeUnitOfWork
from src.modules.practice.domain import DrillResultRepository
from src.modules.practice.infrastructure.repositories import (
    SqlAlchemyDrillResultRepository,
)


class SqlAlchemyPracticeUnitOfWork:
    """Practice repositories sharing one AsyncSession and its transaction."""

    results: DrillResultRepository

    def __init__(self, session: AsyncSession) -> None:
        self.results = SqlAlchemyDrillResultRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[PracticeUnitOfWork]:
        async with self._session.begin():
            yield self
