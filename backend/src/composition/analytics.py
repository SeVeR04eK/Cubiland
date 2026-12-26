"""Wiring of the Analytics module for what runs outside of a request."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import redis.asyncio as redis_async

from src.core.config import settings
from src.modules.analytics.application.visit_report_service import VisitReportService
from src.modules.analytics.infrastructure.unit_of_work import (
    SqlAlchemyAnalyticsUnitOfWork,
)
from src.modules.analytics.infrastructure.visit_counter import RedisVisitCounter


@asynccontextmanager
async def open_visit_reports() -> AsyncIterator[VisitReportService]:
    """The service with connections of its own, for a task or a script."""
    # Imported lazily, as in the Celery tasks.
    from src.infrastructure.database.engine import SessionFactory, engine

    if settings.redis_url is None:
        raise RuntimeError("Visits are counted in Redis: set REDIS_URL.")
    redis = redis_async.from_url(settings.redis_url.get_secret_value())
    try:
        async with SessionFactory() as session:
            yield VisitReportService(
                RedisVisitCounter(redis), SqlAlchemyAnalyticsUnitOfWork(session)
            )
    finally:
        await redis.aclose()
        # The connections belong to the event loop of this run.
        await engine.dispose()
