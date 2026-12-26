import asyncio
from datetime import UTC, datetime

from src.infrastructure.celery_app.celery import app


@app.task(name="analytics.save_visits")
def save_visits() -> int:
    """Beat task: copy the counted visits from Redis to PostgreSQL every hour.

    It stores totals and does not add to them, so running it twice does no harm.
    """

    async def save() -> int:
        # Imported lazily, as in email_tasks.
        from src.composition.analytics import open_visit_reports

        async with open_visit_reports() as reports:
            return await reports.save(datetime.now(UTC).date())

    return asyncio.run(save())
