from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.premium.application.unit_of_work import PremiumUnitOfWork
from src.modules.premium.domain import PremiumAccountRepository
from src.modules.premium.infrastructure.repositories import (
    SqlAlchemyPremiumAccountRepository,
)


class SqlAlchemyPremiumUnitOfWork:
    """The accounts with Premium, with one AsyncSession and its transaction."""

    accounts: PremiumAccountRepository

    def __init__(self, session: AsyncSession) -> None:
        self.accounts = SqlAlchemyPremiumAccountRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[PremiumUnitOfWork]:
        async with self._session.begin():
            yield self
