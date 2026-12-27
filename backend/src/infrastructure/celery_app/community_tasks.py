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


@app.task(name="community.delete_old_messages")
def delete_old_messages() -> int:
    """Beat task: delete what was written in the chat long ago."""

    async def delete() -> int:
        from src.composition.community import open_chat

        async with open_chat() as chat:
            return await chat.delete_old()

    return asyncio.run(delete())
