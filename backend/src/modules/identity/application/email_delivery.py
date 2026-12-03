from datetime import timedelta
from uuid import UUID

import structlog

from src.modules.identity.application.contracts import EmailProvider, IdentityClock
from src.modules.identity.application.exceptions import (
    EmailDeliveryError,
    EmailOutboxPayloadDecryptionError,
)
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
        try:
            async with self._unit_of_work.transaction() as work:
                message = await work.email_outbox.claim(
                    message_id,
                    lease=_DELIVERY_LEASE,
                )
        except EmailOutboxPayloadDecryptionError:
            logger.error(
                "email_outbox_payload_decryption_failed",
                outbox_id=str(message_id),
            )
            raise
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
            message_ids = await work.email_outbox.list_pending_ids(
                limit,
                at=self._clock.now(),
                lease=_DELIVERY_LEASE,
            )

        delivered = 0
        failures = 0
        for message_id in message_ids:
            try:
                delivered += await self.deliver(message_id)
            except EmailDeliveryError:
                failures += 1
        if failures:
            raise EmailDeliveryError()
        return delivered
