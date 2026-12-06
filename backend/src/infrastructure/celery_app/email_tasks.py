import asyncio
from uuid import UUID

from src.infrastructure.celery_app.celery import app


async def _with_dispatcher(operation):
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
        await engine.dispose()


@app.task(name="identity.email_outbox.deliver")
def deliver_email_outbox_message(message_id: str) -> bool:
    from src.modules.identity.application.exceptions import EmailDeliveryError

    try:
        return asyncio.run(
            _with_dispatcher(lambda dispatcher: dispatcher.deliver(UUID(message_id)))
        )
    except EmailDeliveryError:
        return False


@app.task(name="identity.email_outbox.scan_pending")
def scan_pending_email_outbox() -> int:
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
