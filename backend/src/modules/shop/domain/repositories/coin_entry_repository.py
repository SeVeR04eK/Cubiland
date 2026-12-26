from collections.abc import Sequence
from typing import Protocol

from src.modules.shop.domain.coins import CoinEntry
from src.shared.domain import UserId


class CoinEntryRepository(Protocol):
    async def list_for_user(self, user_id: UserId) -> list[CoinEntry]: ...

    async def add(self, entries: Sequence[CoinEntry]) -> None:
        """Store the entries. One that the user already has stays as it is."""
        ...
