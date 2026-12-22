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
    """Solving repositories sharing one AsyncSession and its transaction.

    Like User Profiles' unit of work, ``transaction()`` joins the transaction
    that the authentication reads began on the request's session, instead of
    calling ``session.begin()``, which would refuse to start a second one.
    """

    solves: SolveRepository
    sessions: SolveSessionRepository

    def __init__(self, session: AsyncSession) -> None:
        self.solves = SqlAlchemySolveRepository(session)
        self.sessions = SqlAlchemySolveSessionRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[SolvingUnitOfWork]:
        # BaseException also covers a cancelled request and a failed commit.
        try:
            yield self
            await self._session.commit()
        except BaseException:
            await self._session.rollback()
            raise
