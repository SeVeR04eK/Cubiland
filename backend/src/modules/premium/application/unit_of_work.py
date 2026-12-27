from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.premium.domain import PremiumAccountRepository


class PremiumUnitOfWork(Protocol):
    accounts: PremiumAccountRepository

    def transaction(self) -> AbstractAsyncContextManager[PremiumUnitOfWork]: ...
