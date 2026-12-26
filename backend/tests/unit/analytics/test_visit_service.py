from datetime import UTC, date, datetime, timedelta, timezone

import pytest

from src.modules.analytics.application.visit_service import Visit, VisitService
from src.modules.analytics.domain import DailyCount

pytestmark = pytest.mark.anyio

FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:150.0) Gecko/20100101 Firefox/150.0"
NOON = datetime(2026, 12, 26, 12, tzinfo=UTC)


class RecordingCounter:
    def __init__(self) -> None:
        self.added: list[tuple[date, str, str | None, str]] = []

    async def add(
        self, day: date, *, page: str, referrer: str | None, visitor: str
    ) -> None:
        self.added.append((day, page, referrer, visitor))

    async def counts_of(self, day: date) -> list[DailyCount]:
        raise NotImplementedError


def _visit(address: str = "203.0.113.7", user_agent: str = FIREFOX) -> Visit:
    return Visit(page="/timer", referrer=None, address=address, user_agent=user_agent)


async def _visitors(*visits: tuple[Visit, datetime]) -> list[str]:
    counter = RecordingCounter()
    for visit, at in visits:
        await VisitService(counter).count(visit, at)
    return [visitor for *_, visitor in counter.added]


async def test_the_same_visitor_is_recognised_only_on_the_same_day() -> None:
    first, again, other, next_day = await _visitors(
        (_visit(), NOON),
        (_visit(), NOON + timedelta(hours=1)),
        (_visit(address="203.0.113.8"), NOON),
        (_visit(), NOON + timedelta(days=1)),
    )

    assert first == again
    assert len({first, other, next_day}) == 3


async def test_the_address_and_the_browser_do_not_reach_the_counter() -> None:
    [visitor] = await _visitors((_visit(), NOON))

    assert "203.0.113.7" not in visitor
    assert "Firefox" not in visitor


async def test_days_are_in_utc() -> None:
    counter = RecordingCounter()
    late = datetime(2026, 12, 27, 0, 30, tzinfo=timezone(timedelta(hours=2)))
    await VisitService(counter).count(_visit(), late)

    assert counter.added[0][0] == date(2026, 12, 26)


@pytest.mark.parametrize(
    "user_agent",
    [
        "",
        "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
        "Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/150.0.0.0 Safari/537.36",
    ],
)
async def test_robots_are_not_counted(user_agent: str) -> None:
    assert await _visitors((_visit(user_agent=user_agent), NOON)) == []


async def test_a_phone_with_bot_in_its_name_is_counted() -> None:
    phone = "Mozilla/5.0 (Linux; Android 15; CUBOT X30) Chrome/150.0.0.0 Mobile"

    assert len(await _visitors((_visit(user_agent=phone), NOON))) == 1
