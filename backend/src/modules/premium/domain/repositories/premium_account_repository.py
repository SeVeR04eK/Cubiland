from typing import Protocol

from src.modules.premium.domain.entities import PremiumAccount
from src.shared.domain import UserId


class PremiumAccountRepository(Protocol):
    async def get(self, user_id: UserId) -> PremiumAccount | None: ...

    async def get_by_customer_for_update(
        self, customer_id: str
    ) -> PremiumAccount | None: ...

    async def get_or_add(self, account: PremiumAccount) -> PremiumAccount:
        """Add the account, or return the one that the user has already."""
        ...

    async def update(self, account: PremiumAccount) -> None: ...

    async def delete_customer(self, customer_id: str) -> None: ...
