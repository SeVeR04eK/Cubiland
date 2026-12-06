from datetime import timedelta
from uuid import UUID, uuid4

import structlog

from src.modules.identity.application.contracts import EmailProvider, IdentityClock
from src.modules.identity.application.email_outbox import (
    MAX_EMAIL_DELIVERY_ATTEMPTS,
    EmailDeliveryMessage,
)
from src.modules.identity.application.exceptions import (
    EmailDeliveryError,
    EmailOutboxPayloadDecryptionError,
)
from src.modules.identity.application.unit_of_work import IdentityUnitOfWork

logger = structlog.get_logger("identity.email")
_DELIVERY_LEASE = timedelta(minutes=2)
_RETRY_BASE = timedelta(seconds=30)
_RETRY_MAX = timedelta(hours=1)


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
        now = self._clock.now()
        lease_token = uuid4()
        payload_error = False
        async with self._unit_of_work.transaction() as work:
            try:
                message = await work.email_outbox.claim(
                    message_id,
                    at=now,
                    lease=_DELIVERY_LEASE,
                    lease_token=lease_token,
                )
            except EmailOutboxPayloadDecryptionError:
                payload_error = True
                await work.email_outbox.record_failure(
                    message_id,
                    at=now,
                    lease_token=lease_token,
                    next_attempt_at=None,
                    error_code="payload_decryption_failed",
                )
                message = None
        if payload_error:
            logger.error(
                "email_outbox_payload_decryption_failed",
                outbox_id=str(message_id),
            )
            raise EmailOutboxPayloadDecryptionError()
        if message is None:
            return False

        try:
            await self._email_provider.send(
                recipient=message.recipient,
                subject=message.subject,
                body=message.body,
            )
        except EmailDeliveryError as error:
            await self._record_failure(message, lease_token, error)
            logger.error(
                "email_outbox_delivery_deferred",
                outbox_id=str(message.id),
                error_code=error.error_code,
            )
            raise
        except Exception as error:
            delivery_error = EmailDeliveryError(error_code="unexpected_provider_error")
            await self._record_failure(message, lease_token, delivery_error)
            logger.error(
                "email_outbox_delivery_deferred",
                outbox_id=str(message.id),
                error_type=type(error).__name__,
            )
            raise delivery_error from None

        async with self._unit_of_work.transaction() as work:
            marked_sent = await work.email_outbox.mark_sent(
                message.id,
                at=self._clock.now(),
                lease_token=lease_token,
            )
        if not marked_sent:
            logger.warning(
                "email_outbox_lease_lost_before_completion",
                outbox_id=str(message.id),
            )
        return marked_sent

    async def _record_failure(
        self,
        message: EmailDeliveryMessage,
        lease_token: UUID,
        error: EmailDeliveryError,
    ) -> None:
        now = self._clock.now()
        next_attempt_at = None
        if error.retryable and message.attempt_count < MAX_EMAIL_DELIVERY_ATTEMPTS:
            delay = min(
                _RETRY_BASE * 2 ** (message.attempt_count - 1),
                _RETRY_MAX,
            )
            next_attempt_at = now + delay
        async with self._unit_of_work.transaction() as work:
            updated = await work.email_outbox.record_failure(
                message.id,
                at=now,
                lease_token=lease_token,
                next_attempt_at=next_attempt_at,
                error_code=error.error_code,
            )
        if not updated:
            logger.warning(
                "email_outbox_lease_lost_before_failure_recorded",
                outbox_id=str(message.id),
            )

    async def deliver_pending(self, *, limit: int = 100) -> int:
        async with self._unit_of_work.transaction() as work:
            message_ids = await work.email_outbox.list_pending_ids(
                limit,
                at=self._clock.now(),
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
