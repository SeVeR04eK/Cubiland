import base64
import hashlib
import json
from datetime import UTC, datetime, timedelta
from uuid import UUID

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import and_, delete, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.config import Settings, settings
from src.modules.identity.application.email_outbox import (
    MAX_EMAIL_DELIVERY_ATTEMPTS,
    EmailDeliveryMessage,
)
from src.modules.identity.application.exceptions import (
    EmailOutboxPayloadDecryptionError,
)
from src.modules.identity.infrastructure.models import EmailOutboxModel


class SqlAlchemyEmailOutboxRepository:
    """Outbox storage with lease-based claiming.

    Status lifecycle: pending -> processing (leased) -> sent | pending (retry
    scheduled) | failed. A ``processing`` row whose lease expired belongs to a
    crashed worker and may be claimed again. Payloads are encrypted because
    email bodies contain raw verification and password-reset tokens.
    """

    def __init__(
        self,
        session: AsyncSession,
        config: Settings = settings,
    ) -> None:
        self._session = session
        self._config = config
        self._fernet: Fernet | None = None

    async def add(self, message: EmailDeliveryMessage) -> None:
        now = datetime.now(UTC)
        self._session.add(
            EmailOutboxModel(
                id=message.id,
                user_id=message.user_id,
                encrypted_payload=self._encrypt(message),
                created_at=now,
                attempt_count=0,
                status="pending",
                available_at=now,
            )
        )

    async def list_pending_ids(
        self,
        limit: int,
        *,
        at: datetime,
    ) -> list[UUID]:
        await self._fail_exhausted_expired_leases(at)
        # Due retries, plus messages abandoned by a crashed worker.
        statement = (
            select(EmailOutboxModel.id)
            .where(
                or_(
                    (EmailOutboxModel.status == "pending")
                    & (EmailOutboxModel.available_at <= at),
                    (EmailOutboxModel.status == "processing")
                    & (EmailOutboxModel.lease_expires_at <= at),
                ),
            )
            .order_by(EmailOutboxModel.created_at)
            .limit(limit)
        )
        return list((await self._session.scalars(statement)).all())

    async def claim(
        self,
        message_id: UUID,
        *,
        at: datetime,
        lease: timedelta,
        lease_token: UUID,
    ) -> EmailDeliveryMessage | None:
        await self._fail_exhausted_expired_leases(at)
        model = await self._session.scalar(
            select(EmailOutboxModel)
            .where(
                EmailOutboxModel.id == message_id,
                or_(
                    (EmailOutboxModel.status == "pending")
                    & (EmailOutboxModel.available_at <= at),
                    (EmailOutboxModel.status == "processing")
                    & (EmailOutboxModel.lease_expires_at <= at),
                ),
            )
            # skip_locked: a concurrent claimer gets None right away instead of
            # queueing behind the first one.
            .with_for_update(skip_locked=True)
        )
        if model is None:
            return None

        # Counted at claim time, so an attempt that crashes mid-send still
        # uses up one of MAX_EMAIL_DELIVERY_ATTEMPTS.
        model.attempt_count += 1
        model.last_attempt_at = at
        model.status = "processing"
        model.lease_token = lease_token
        model.lease_expires_at = at + lease
        await self._session.flush()
        return self._decrypt(model)

    async def _fail_exhausted_expired_leases(self, at: datetime) -> None:
        """Fail abandoned messages that have no attempts left.

        Otherwise an expired lease would make them claimable again, past the
        attempt limit.
        """
        await self._session.execute(
            update(EmailOutboxModel)
            .where(
                EmailOutboxModel.status == "processing",
                EmailOutboxModel.lease_expires_at <= at,
                EmailOutboxModel.attempt_count >= MAX_EMAIL_DELIVERY_ATTEMPTS,
            )
            .values(
                status="failed",
                failed_at=at,
                last_error_code="delivery_attempts_exhausted",
                lease_token=None,
                lease_expires_at=None,
            )
        )

    async def mark_sent(
        self, message_id: UUID, *, at: datetime, lease_token: UUID
    ) -> bool:
        # Like record_failure: only the holder of the current, unexpired lease
        # may finish the message. False means the lease was lost.
        model = await self._session.scalar(
            select(EmailOutboxModel)
            .where(
                EmailOutboxModel.id == message_id,
                EmailOutboxModel.status == "processing",
                EmailOutboxModel.lease_token == lease_token,
                EmailOutboxModel.lease_expires_at > at,
            )
            .with_for_update()
        )
        if model is None:
            return False
        model.sent_at = at
        model.status = "sent"
        model.lease_token = None
        model.lease_expires_at = None
        model.last_error_code = None
        return True

    async def record_failure(
        self,
        message_id: UUID,
        *,
        at: datetime,
        lease_token: UUID,
        next_attempt_at: datetime | None,
        error_code: str,
    ) -> bool:
        model = await self._session.scalar(
            select(EmailOutboxModel)
            .where(
                EmailOutboxModel.id == message_id,
                EmailOutboxModel.status == "processing",
                EmailOutboxModel.lease_token == lease_token,
                EmailOutboxModel.lease_expires_at > at,
            )
            .with_for_update()
        )
        if model is None:
            return False
        model.status = "pending" if next_attempt_at is not None else "failed"
        model.available_at = next_attempt_at or at
        model.failed_at = None if next_attempt_at is not None else at
        model.last_error_code = error_code[:64]
        model.lease_token = None
        model.lease_expires_at = None
        return True

    async def delete_finished(
        self, *, sent_before: datetime, failed_before: datetime
    ) -> int:
        result = await self._session.execute(
            delete(EmailOutboxModel).where(
                or_(
                    and_(
                        EmailOutboxModel.status == "sent",
                        EmailOutboxModel.sent_at <= sent_before,
                    ),
                    and_(
                        EmailOutboxModel.status == "failed",
                        EmailOutboxModel.failed_at <= failed_before,
                    ),
                )
            )
        )
        return int(getattr(result, "rowcount", 0))

    def _cipher(self) -> Fernet:
        if self._fernet is None:
            configured_key = self._config.email_outbox_encryption_key
            # Development fallback only: production settings require a
            # dedicated EMAIL_OUTBOX_ENCRYPTION_KEY.
            if configured_key is None:
                configured_key = self._config.jwt_secret_key
            if configured_key is None:
                raise RuntimeError("An email outbox encryption key must be configured.")
            key_material = configured_key.get_secret_value().encode("utf-8")
            # The domain-separation prefix gives a key distinct from any other
            # use of the same secret. Changing the prefix or the secret makes
            # stored payloads undecryptable (they fail as
            # payload_decryption_failed).
            derived_key = hashlib.sha256(
                b"cubiland-email-outbox-encryption-v1\0" + key_material
            ).digest()
            self._fernet = Fernet(base64.urlsafe_b64encode(derived_key))
        return self._fernet

    def _encrypt(self, message: EmailDeliveryMessage) -> str:
        payload = json.dumps(
            {
                "recipient": message.recipient,
                "subject": message.subject,
                "body": message.body,
                "unsubscribe_url": message.unsubscribe_url,
            },
            separators=(",", ":"),
        ).encode("utf-8")
        return self._cipher().encrypt(payload).decode("ascii")

    def _decrypt(self, model: EmailOutboxModel) -> EmailDeliveryMessage:
        try:
            payload = json.loads(
                self._cipher().decrypt(model.encrypted_payload.encode("ascii"))
            )
            if not isinstance(payload, dict) or not all(
                isinstance(payload.get(field), str)
                for field in ("recipient", "subject", "body")
            ):
                raise EmailOutboxPayloadDecryptionError()
            return EmailDeliveryMessage(
                id=model.id,
                user_id=model.user_id,
                recipient=payload["recipient"],
                subject=payload["subject"],
                body=payload["body"],
                attempt_count=model.attempt_count,
                # Emails that were waiting before there was such an address have none.
                unsubscribe_url=payload.get("unsubscribe_url"),
            )
        except (
            InvalidToken,
            UnicodeDecodeError,
            json.JSONDecodeError,
            KeyError,
            TypeError,
        ):
            raise EmailOutboxPayloadDecryptionError() from None
