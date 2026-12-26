import asyncio

import structlog

from src.infrastructure.celery_app.celery import app

logger = structlog.get_logger(__name__)


@app.task(name="identity.cleanup.delete_expired")
def delete_expired_identity_data() -> dict[str, int]:
    """Beat task: delete expired links, sessions and emails once a day.

    Running it twice does no harm, and a day that it misses is made up for by
    the next one.
    """

    async def clean_up() -> dict[str, int]:
        # Imported lazily, as in email_tasks.
        from src.composition.identity import build_identity_unit_of_work
        from src.infrastructure.database.engine import SessionFactory, engine
        from src.modules.identity.application.cleanup_service import CleanupService
        from src.modules.identity.infrastructure.runtime import SystemClock

        try:
            async with SessionFactory() as session:
                service = CleanupService(
                    build_identity_unit_of_work(session), SystemClock()
                )
                return await service.delete_expired()
        finally:
            # The connections belong to the event loop of this run.
            await engine.dispose()

    deleted = asyncio.run(clean_up())
    logger.info("expired_identity_data_deleted", **deleted)
    return deleted
