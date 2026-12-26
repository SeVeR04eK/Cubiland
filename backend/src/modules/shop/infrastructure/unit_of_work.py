from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.shop.application.unit_of_work import ShopUnitOfWork
from src.modules.shop.domain import CoinEntryRepository, LookRepository
from src.modules.shop.infrastructure.repositories import (
    SqlAlchemyCoinEntryRepository,
    SqlAlchemyLookRepository,
)


class SqlAlchemyShopUnitOfWork:
    """Shop repositories sharing one AsyncSession and its transaction."""

    coins: CoinEntryRepository
    looks: LookRepository

    def __init__(self, session: AsyncSession) -> None:
        self.coins = SqlAlchemyCoinEntryRepository(session)
        self.looks = SqlAlchemyLookRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[ShopUnitOfWork]:
        async with self._session.begin():
            yield self
