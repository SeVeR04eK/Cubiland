import asyncio

from src.infrastructure.celery_app.celery import app


@app.task(name="reminders.send_due")
def send_due_reminders() -> int:
    """Beat task: write the emails that remind of a lesson.

    Running it twice does no harm, because each reminder is due only once.
    """

    async def send() -> int:
        # Imported lazily, as in email_tasks.
        from src.composition.reminders import open_reminder_sender

        async with open_reminder_sender() as reminders:
            return await reminders.send_due()

    return asyncio.run(send())
