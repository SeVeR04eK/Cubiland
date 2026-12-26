from collections.abc import Sequence
from datetime import date
from typing import Protocol

from src.modules.analytics.domain.entities import DailyCount


class DailyCountRepository(Protocol):
    async def raise_to(self, counts: Sequence[DailyCount]) -> None:
        """Store the counts, but never lower one that is already stored."""
        ...

    async def list_between(self, first: date, last: date) -> list[DailyCount]: ...
