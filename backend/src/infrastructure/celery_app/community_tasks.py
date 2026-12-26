import asyncio

from src.infrastructure.celery_app.celery import app


@app.task(name="community.renew_leaderboards")
def renew_leaderboards() -> int:
    """Beat task: find the best results of everyone who can be on a leaderboard.

    Running it twice does no harm.
    """

    async def renew() -> int:
        # Imported lazily, as in email_tasks.
        from src.composition.community import open_leaderboards

        async with open_leaderboards() as leaderboards:
            return await leaderboards.renew_all()

    return asyncio.run(renew())
