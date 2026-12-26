from datetime import date
from typing import Protocol

from src.modules.analytics.domain import DailyCount

# How many days the counter remembers, so that nothing is lost when the worker that
# stores the counts stands still for a day.
COUNTER_DAYS = 3


class VisitCounter(Protocol):
    """Counts the visits of the last days, before they are stored."""

    async def add(
        self, day: date, *, page: str, referrer: str | None, visitor: str
    ) -> None:
        """Count one opened page. ``visitor`` itself must not be stored."""
        ...

    async def counts_of(self, day: date) -> list[DailyCount]: ...
