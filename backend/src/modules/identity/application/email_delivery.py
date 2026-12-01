from datetime import timedelta
from uuid import UUID

import structlog

from src.modules.identity.application.contracts import EmailProvider, IdentityClock
from src.modules.identity.application.exceptions import EmailDeliveryError
from src.modules.identity.application.unit_of_work import IdentityUnitOfWork

logger = structlog.get_logger("identity.email")
_DELIVERY_LEASE = timedelta(minutes=1)


class EmailOutboxDispatcher:
    def __init__(
        self,
        unit_of_work: IdentityUnitOfWork,
        email_provider: EmailProvider,
        clock: IdentityClock,
    ) -> None:
        self._unit_of_work = unit_of_work
        self._email_provider = email_provider
        self._clock = clock

    async def deliver(self, message_id: UUID) -> bool:
        async with self._unit_of_work.transaction() as work:
            message = await work.email_outbox.claim(
                message_id,
                at=self._clock.now(),
                lease=_DELIVERY_LEASE,
            )
        if message is None:
            return False

        try:
            await self._email_provider.send(
                recipient=message.recipient,
                subject=message.subject,
                body=message.body,
            )
        except EmailDeliveryError:
            logger.error(
                "email_outbox_delivery_deferred",
                outbox_id=str(message.id),
            )
            raise

        async with self._unit_of_work.transaction() as work:
            await work.email_outbox.mark_sent(message.id, at=self._clock.now())
        return True

    async def deliver_pending(self, *, limit: int = 100) -> int:
        async with self._unit_of_work.transaction() as work:
            message_ids = await work.email_outbox.list_pending_ids(limit)

        delivered = 0
        for message_id in message_ids:
            delivered += await self.deliver(message_id)
        return delivered
