from datetime import date
from typing import Protocol

from src.modules.community.domain.entities import (
    Competition,
    CompetitionEntry,
    PlacedEntry,
)
from src.shared.domain import UserId


class CompetitionRepository(Protocol):
    """Only finished entries of users with a visible profile have a place.

    The lowest average comes first, and of equal ones that with the best solve.
    A DNF as the average comes after every time.
    """

    async def get(self, week: date) -> Competition | None: ...

    async def add(self, competition: Competition) -> None:
        """Store it, unless the week already has one."""
        ...

    async def get_entry(self, user_id: UserId, week: date) -> CompetitionEntry: ...

    async def get_entry_for_update(
        self, user_id: UserId, week: date
    ) -> CompetitionEntry:
        """Other changes of the entry wait until the transaction ends."""
        ...

    async def update_entry(self, entry: CompetitionEntry) -> None: ...

    async def list_top(self, week: date, limit: int) -> list[PlacedEntry]: ...

    async def get_place(self, user_id: UserId, week: date) -> int | None: ...
