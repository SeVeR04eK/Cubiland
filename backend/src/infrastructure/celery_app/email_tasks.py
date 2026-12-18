import asyncio
from uuid import UUID

from src.infrastructure.celery_app.celery import app


async def _with_dispatcher(operation):
    # Imported lazily so registering the tasks (worker and Beat startup) does
    # not import the database engine and the identity stack.
    from src.infrastructure.database.engine import SessionFactory, engine
    from src.modules.identity.application.email_delivery import EmailOutboxDispatcher
    from src.modules.identity.infrastructure.email_provider import build_email_provider
    from src.modules.identity.infrastructure.runtime import SystemClock
    from src.modules.identity.infrastructure.unit_of_work import (
        SqlAlchemyIdentityUnitOfWork,
    )
    from src.modules.user_profiles.infrastructure.repositories import (
        SqlAlchemyUserProfileRepository,
    )

    try:
        async with SessionFactory() as session:
            dispatcher = EmailOutboxDispatcher(
                SqlAlchemyIdentityUnitOfWork(
                    session,
                    SqlAlchemyUserProfileRepository(session),
                ),
                build_email_provider(),
                SystemClock(),
            )
            return await operation(dispatcher)
    finally:
        # Every task runs in a new event loop (asyncio.run), and asyncpg
        # connections are bound to the loop that opened them. Drop the pool so
        # the next task does not reuse connections from a closed loop.
        await engine.dispose()


@app.task(name="identity.email_outbox.deliver")
def deliver_email_outbox_message(message_id: str) -> bool:
    from src.modules.identity.application.exceptions import EmailDeliveryError

    # Delivery failures are not re-raised: the dispatcher has already recorded
    # the next attempt time in the outbox row, and the DB is the only retry
    # mechanism (Celery has no retry policy).
    try:
        return asyncio.run(
            _with_dispatcher(lambda dispatcher: dispatcher.deliver(UUID(message_id)))
        )
    except EmailDeliveryError:
        return False


@app.task(name="identity.email_outbox.scan_pending")
def scan_pending_email_outbox() -> int:
    """Beat task: publish a deliver task for each due outbox message.

    It only lists IDs and does not claim anything. If a message is published
    twice, or is already being delivered by the API process, the extra claim
    loses on the lease and does nothing.
    """

    async def scan_and_publish() -> int:
        from datetime import UTC, datetime

        from src.core.config import settings
        from src.infrastructure.database.engine import SessionFactory, engine
        from src.modules.identity.infrastructure.unit_of_work import (
            SqlAlchemyIdentityUnitOfWork,
        )
        from src.modules.user_profiles.infrastructure.repositories import (
            SqlAlchemyUserProfileRepository,
        )

        try:
            async with SessionFactory() as session:
                unit_of_work = SqlAlchemyIdentityUnitOfWork(
                    session,
                    SqlAlchemyUserProfileRepository(session),
                )
                async with unit_of_work.transaction() as work:
                    message_ids = await work.email_outbox.list_pending_ids(
                        100,
                        at=datetime.now(UTC),
                    )
            for message_id in message_ids:
                app.send_task(
                    "identity.email_outbox.deliver",
                    args=[str(message_id)],
                    queue=settings.celery_task_default_queue,
                )
            return len(message_ids)
        finally:
            await engine.dispose()

    return asyncio.run(scan_and_publish())
