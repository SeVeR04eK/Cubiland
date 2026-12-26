from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.algorithms.application.unit_of_work import AlgorithmsUnitOfWork
from src.modules.algorithms.domain import (
    AlgorithmAttemptRepository,
    CaseMarkRepository,
)
from src.modules.algorithms.infrastructure.repositories import (
    SqlAlchemyAlgorithmAttemptRepository,
    SqlAlchemyCaseMarkRepository,
)


class SqlAlchemyAlgorithmsUnitOfWork:
    """Algorithms repositories sharing one AsyncSession and its transaction."""

    attempts: AlgorithmAttemptRepository
    marks: CaseMarkRepository

    def __init__(self, session: AsyncSession) -> None:
        self.attempts = SqlAlchemyAlgorithmAttemptRepository(session)
        self.marks = SqlAlchemyCaseMarkRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[AlgorithmsUnitOfWork]:
        async with self._session.begin():
            yield self
