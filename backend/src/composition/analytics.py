"""Wiring of the Analytics module for tasks, scripts and the admin panel."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated

import redis.asyncio as redis_async
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.composition.user_profiles import admin_id
from src.core.config import settings
from src.infrastructure.database.session import get_session
from src.infrastructure.redis import get_redis_client
from src.modules.analytics.application.visit_report_service import VisitReportService
from src.modules.analytics.infrastructure.unit_of_work import (
    SqlAlchemyAnalyticsUnitOfWork,
)
from src.modules.analytics.infrastructure.visit_counter import RedisVisitCounter
from src.modules.analytics.presentation.admin_router import build_admin_router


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


async def get_visit_report_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> VisitReportService:
    redis = get_redis_client()
    return VisitReportService(
        RedisVisitCounter(redis) if redis is not None else None,
        SqlAlchemyAnalyticsUnitOfWork(session),
    )


def build_admin_visits_router() -> APIRouter:
    return build_admin_router(admin_id, get_visit_report_service)
