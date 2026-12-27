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
# Must outlast one provider call (10 s HTTP timeout) and the Celery hard time
# limit (60 s), so a live worker never loses its lease mid-send.
_DELIVERY_LEASE = timedelta(minutes=2)
# Retry backoff: 30 s, 60 s, 120 s, ... capped at one hour.
_RETRY_BASE = timedelta(seconds=30)
_RETRY_MAX = timedelta(hours=1)


class EmailOutboxDispatcher:
    """Deliver outbox messages under a DB lease; delivery is at-least-once.

    ``deliver`` uses three short transactions: claim, send with no transaction
    open, then record the outcome. The random lease token fences out a worker
    whose lease expired and was taken over by another, so only the current
    holder can mark a message sent or failed. A worker that loses its lease
    after sending causes a duplicate email rather than a lost one.
    """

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
                # Returns None, without waiting, when the message is not due or
                # another worker holds its lease.
                message = await work.email_outbox.claim(
                    message_id,
                    at=now,
                    lease=_DELIVERY_LEASE,
                    lease_token=lease_token,
                )
            except EmailOutboxPayloadDecryptionError:
                # claim() took the lease before decrypting, so the lease token
                # is valid here. Retrying cannot help, so fail permanently; the
                # error is caught, so this transaction still commits.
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
                unsubscribe_url=message.unsubscribe_url,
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
        # None marks the message permanently failed.
        next_attempt_at = None
        if error.retryable and message.attempt_count < MAX_EMAIL_DELIVERY_ATTEMPTS:
            # attempt_count was already incremented by claim(), hence the -1.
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
        """Deliver all due messages; raise afterwards if any of them failed.

        Used by ``scripts/retry_email_outbox.py``. One failure does not stop the
        rest of the batch.
        """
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
