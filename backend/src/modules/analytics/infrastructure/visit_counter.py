from datetime import date, timedelta

import redis.asyncio as redis_async
import structlog

from src.modules.analytics.application.contracts import COUNTER_DAYS
from src.modules.analytics.domain import CountKind, DailyCount

logger = structlog.get_logger(__name__)

_KEPT_FOR = timedelta(days=COUNTER_DAYS)
# Far more than there are pages and sites that link here. The pages come from the
# browser, so a script could make up new ones without an end.
_MAX_NAMES = 2000


class RedisVisitCounter:
    """Counts visits in Redis, so that opening a page writes nothing to PostgreSQL.

    The visitors of a day are kept as a HyperLogLog. It can tell how many different
    ones there were, to about one percent, but not who.
    """

    def __init__(self, redis: redis_async.Redis) -> None:
        self._redis = redis

    async def add(
        self, day: date, *, page: str, referrer: str | None, visitor: str
    ) -> None:
        names = [f"{CountKind.PAGE}:{page}"]
        if referrer is not None:
            names.append(f"{CountKind.REFERRER}:{referrer}")
        counts, visitors = _counts_key(day), _visitors_key(day)
        try:
            async with self._redis.pipeline() as pipeline:
                pipeline.hmget(counts, names)
                pipeline.hlen(counts)
                known, size = await pipeline.execute()
                for name, count in zip(names, known, strict=True):
                    if count is not None or size < _MAX_NAMES:
                        pipeline.hincrby(counts, name, 1)
                pipeline.pfadd(visitors, visitor)
                pipeline.expire(counts, _KEPT_FOR)
                pipeline.expire(visitors, _KEPT_FOR)
                await pipeline.execute()
        except redis_async.RedisError as error:
            # A visit that is not counted must not disturb the visitor.
            logger.warning("visit_not_counted", reason=type(error).__name__)

    async def counts_of(self, day: date) -> list[DailyCount]:
        async with self._redis.pipeline() as pipeline:
            pipeline.hgetall(_counts_key(day))
            pipeline.pfcount(_visitors_key(day))
            fields, visitors = await pipeline.execute()
        counts = [
            _count_from_field(day, field.decode(), int(value))
            for field, value in fields.items()
        ]
        if visitors > 0:
            counts.append(DailyCount(day=day, kind=CountKind.VISITORS, count=visitors))
        return counts


def _counts_key(day: date) -> str:
    return f"visits:{day}:counts"


def _visitors_key(day: date) -> str:
    return f"visits:{day}:visitors"


def _count_from_field(day: date, field: str, count: int) -> DailyCount:
    kind, _, name = field.partition(":")
    return DailyCount(day=day, kind=CountKind(kind), name=name, count=count)
