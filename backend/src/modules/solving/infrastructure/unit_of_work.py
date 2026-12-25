from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.solving.application.unit_of_work import SolvingUnitOfWork
from src.modules.solving.domain import SolveRepository, SolveSessionRepository
from src.modules.solving.infrastructure.repositories import (
    SqlAlchemySolveRepository,
    SqlAlchemySolveSessionRepository,
)


class SqlAlchemySolvingUnitOfWork:
    """Solving repositories sharing one AsyncSession and its transaction."""

    solves: SolveRepository
    sessions: SolveSessionRepository

    def __init__(self, session: AsyncSession) -> None:
        self.solves = SqlAlchemySolveRepository(session)
        self.sessions = SqlAlchemySolveSessionRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[SolvingUnitOfWork]:
        async with self._session.begin():
            yield self
