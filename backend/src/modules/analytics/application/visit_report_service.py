from collections import Counter
from dataclasses import dataclass
from datetime import date, timedelta

from src.modules.analytics.application.contracts import COUNTER_DAYS, VisitCounter
from src.modules.analytics.application.unit_of_work import AnalyticsUnitOfWork
from src.modules.analytics.domain import CountKind


@dataclass(frozen=True, slots=True)
class DayReport:
    day: date
    visitors: int
    views: int


@dataclass(frozen=True, slots=True)
class VisitReport:
    """What happened on the days of a period, the newest first."""

    days: list[DayReport]
    # Names with their sums, the highest first.
    pages: list[tuple[str, int]]
    referrers: list[tuple[str, int]]


class VisitReportService:
    def __init__(
        self, counter: VisitCounter | None, unit_of_work: AnalyticsUnitOfWork
    ) -> None:
        self._counter = counter
        self._unit_of_work = unit_of_work

    async def save(self, today: date) -> int:
        """Store what the counter still knows, however often this runs."""
        # Without Redis nothing is counted, such as in development.
        if self._counter is None:
            return 0
        counts = [
            count
            for ago in range(COUNTER_DAYS)
            for count in await self._counter.counts_of(today - timedelta(days=ago))
        ]
        async with self._unit_of_work.transaction() as work:
            await work.counts.raise_to(counts)
        return len(counts)

    async def report(self, first: date, last: date) -> VisitReport:
        visitors: Counter[date] = Counter()
        views: Counter[date] = Counter()
        pages: Counter[str] = Counter()
        referrers: Counter[str] = Counter()
        for count in await self._unit_of_work.counts.list_between(first, last):
            match count.kind:
                case CountKind.VISITORS:
                    visitors[count.day] += count.count
                case CountKind.PAGE:
                    views[count.day] += count.count
                    pages[count.name] += count.count
                case CountKind.REFERRER:
                    referrers[count.name] += count.count
        days = [last - timedelta(days=ago) for ago in range((last - first).days + 1)]
        return VisitReport(
            days=[DayReport(day, visitors[day], views[day]) for day in days],
            pages=pages.most_common(),
            referrers=referrers.most_common(),
        )
