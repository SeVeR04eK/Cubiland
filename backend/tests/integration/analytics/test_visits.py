"""Counting visits in Redis and storing them in PostgreSQL."""

from collections.abc import AsyncIterator
from datetime import date, timedelta

import pytest
import redis.asyncio as redis_async
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.modules.analytics.application.visit_report_service import (
    DayReport,
    VisitReportService,
)
from src.modules.analytics.domain import CountKind
from src.modules.analytics.infrastructure import visit_counter
from src.modules.analytics.infrastructure.unit_of_work import (
    SqlAlchemyAnalyticsUnitOfWork,
)
from src.modules.analytics.infrastructure.visit_counter import RedisVisitCounter

pytestmark = pytest.mark.anyio

TODAY = date(2026, 12, 26)
YESTERDAY = TODAY - timedelta(days=1)


@pytest.fixture
async def redis_client() -> AsyncIterator[redis_async.Redis]:
    # A database that no other test uses.
    client = redis_async.from_url("redis://127.0.0.1:6379/13")
    try:
        await client.ping()
    except redis_async.RedisError:
        pytest.skip("Redis is not available")
    await client.flushdb()
    yield client
    await client.flushdb()
    await client.aclose()


@pytest.fixture
def counter(redis_client: redis_async.Redis) -> RedisVisitCounter:
    return RedisVisitCounter(redis_client)


@pytest.fixture
async def reports(
    counter: RedisVisitCounter,
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> AsyncIterator[VisitReportService]:
    async with isolated_session_factory() as session:
        yield VisitReportService(counter, SqlAlchemyAnalyticsUnitOfWork(session))


async def test_counts_pages_visitors_and_referrers(counter: RedisVisitCounter) -> None:
    await counter.add(TODAY, page="/", referrer="www.reddit.com", visitor="ann")
    await counter.add(TODAY, page="/timer", referrer=None, visitor="ann")
    await counter.add(TODAY, page="/timer", referrer=None, visitor="ben")
    await counter.add(YESTERDAY, page="/", referrer=None, visitor="ann")

    counts = {(c.kind, c.name): c.count for c in await counter.counts_of(TODAY)}

    assert counts == {
        (CountKind.PAGE, "/"): 1,
        (CountKind.PAGE, "/timer"): 2,
        (CountKind.REFERRER, "www.reddit.com"): 1,
        (CountKind.VISITORS, ""): 2,
    }


async def test_redis_forgets_the_visitors_and_never_holds_them_by_name(
    counter: RedisVisitCounter, redis_client: redis_async.Redis
) -> None:
    await counter.add(TODAY, page="/", referrer=None, visitor="ann")

    for key in await redis_client.keys("visits:*"):
        assert 0 < await redis_client.ttl(key) <= timedelta(days=3).total_seconds()
        assert b"ann" not in (await redis_client.dump(key) or b"")


async def test_invented_pages_cannot_fill_the_memory(
    counter: RedisVisitCounter, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(visit_counter, "_MAX_NAMES", 2)
    for page in ("/a", "/b", "/c"):
        await counter.add(TODAY, page=page, referrer=None, visitor="ann")
    await counter.add(TODAY, page="/a", referrer="new.example.test", visitor="ben")

    counts = {c.name: c.count for c in await counter.counts_of(TODAY)}
    # Visitors and the known pages are still counted.
    assert counts == {"/a": 2, "/b": 1, "": 2}


async def test_saving_twice_stores_totals_and_never_lowers_them(
    counter: RedisVisitCounter,
    reports: VisitReportService,
    redis_client: redis_async.Redis,
) -> None:
    await counter.add(YESTERDAY, page="/", referrer="www.google.com", visitor="ann")
    await counter.add(TODAY, page="/", referrer=None, visitor="ann")
    await counter.add(TODAY, page="/timer", referrer=None, visitor="ann")
    await reports.save(TODAY)
    await reports.save(TODAY)
    # Redis was restarted without its data, and one more visit came.
    await redis_client.flushdb()
    await counter.add(TODAY, page="/timer", referrer=None, visitor="ben")
    await reports.save(TODAY)

    report = await reports.report(YESTERDAY - timedelta(days=1), TODAY)

    assert report.days == [
        DayReport(TODAY, visitors=1, views=2),
        DayReport(YESTERDAY, visitors=1, views=1),
        DayReport(YESTERDAY - timedelta(days=1), visitors=0, views=0),
    ]
    assert report.pages == [("/", 2), ("/timer", 1)]
    assert report.referrers == [("www.google.com", 1)]


async def test_a_worker_that_stood_still_for_a_day_catches_up(
    counter: RedisVisitCounter, reports: VisitReportService
) -> None:
    await counter.add(YESTERDAY, page="/", referrer=None, visitor="ann")
    await reports.save(TODAY + timedelta(days=1))

    report = await reports.report(YESTERDAY, YESTERDAY)

    assert report.days == [DayReport(YESTERDAY, visitors=1, views=1)]


async def test_a_day_without_visits_stores_nothing(reports: VisitReportService) -> None:
    assert await reports.save(TODAY) == 0
