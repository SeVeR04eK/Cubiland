import hashlib
import re
from dataclasses import dataclass
from datetime import UTC, datetime

from src.modules.analytics.application.contracts import VisitCounter

# Search engines run the app, and messengers open links for their previews.
# Cubot is a brand of phones.
_ROBOT = re.compile(r"(?<!cu)bot|crawl|spider|slurp|preview|headless|lighthouse", re.I)


@dataclass(frozen=True, slots=True, kw_only=True)
class Visit:
    """An opened page. The address and the browser are used only to count people."""

    page: str
    referrer: str | None
    address: str
    user_agent: str


class VisitService:
    def __init__(self, counter: VisitCounter) -> None:
        self._counter = counter

    async def count(self, visit: Visit, at: datetime) -> None:
        if not visit.user_agent or _ROBOT.search(visit.user_agent):
            return
        day = at.astimezone(UTC).date()
        # With the day in it, nobody is recognised on the next one.
        visitor = f"{day}|{visit.address}|{visit.user_agent}"
        await self._counter.add(
            day,
            page=visit.page,
            referrer=visit.referrer,
            visitor=hashlib.sha256(visitor.encode()).hexdigest(),
        )
