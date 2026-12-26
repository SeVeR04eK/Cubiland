import asyncio

from src.infrastructure.celery_app.celery import app


@app.task(name="media.delete_unused")
def delete_unused_media() -> int:
    """Beat task: delete images that nothing refers to, such as replaced pictures.

    Running it twice does no harm, and an image that it misses goes the next time.
    """

    async def delete() -> int:
        # Imported lazily, as in email_tasks.
        from src.composition.media import open_media

        async with open_media() as media:
            return await media.delete_unused()

    return asyncio.run(delete())
