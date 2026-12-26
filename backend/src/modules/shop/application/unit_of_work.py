from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.shop.domain import CoinEntryRepository, LookRepository


class ShopUnitOfWork(Protocol):
    """Shop repositories that share one database transaction.

    Writes run inside ``transaction()``, which commits when the block exits
    normally and rolls back when it raises.
    """

    coins: CoinEntryRepository
    looks: LookRepository

    def transaction(self) -> AbstractAsyncContextManager[ShopUnitOfWork]: ...
