import base64
import hashlib
import json
from datetime import UTC, datetime, timedelta
from uuid import UUID

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.core.config import Settings, settings
from src.modules.identity.application.email_outbox import EmailDeliveryMessage
from src.modules.identity.application.exceptions import (
    EmailOutboxPayloadDecryptionError,
)
from src.modules.identity.infrastructure.models import EmailOutboxModel


class SqlAlchemyEmailOutboxRepository:
    def __init__(
        self,
        session: AsyncSession,
        config: Settings = settings,
    ) -> None:
        self._session = session
        self._config = config
        self._fernet: Fernet | None = None

    async def add(self, message: EmailDeliveryMessage) -> None:
        self._session.add(
            EmailOutboxModel(
                id=message.id,
                user_id=message.user_id,
                encrypted_payload=self._encrypt(message),
                created_at=datetime.now(UTC),
                attempt_count=0,
            )
        )

    async def list_pending_ids(
        self,
        limit: int,
        *,
        at: datetime,
        lease: timedelta,
    ) -> list[UUID]:
        statement = (
            select(EmailOutboxModel.id)
            .where(
                EmailOutboxModel.sent_at.is_(None),
                (
                    EmailOutboxModel.last_attempt_at.is_(None)
                    | (EmailOutboxModel.last_attempt_at <= at - lease)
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
        lease: timedelta,
    ) -> EmailDeliveryMessage | None:
        model = await self._session.scalar(
            select(EmailOutboxModel)
            .where(EmailOutboxModel.id == message_id)
            .with_for_update()
        )
        if model is None or model.sent_at is not None:
            return None
        at = datetime.now(UTC)
        if model.last_attempt_at is not None and model.last_attempt_at > at - lease:
            return None

        model.attempt_count += 1
        model.last_attempt_at = at
        return self._decrypt(model)

    async def mark_sent(self, message_id: UUID, *, at: datetime) -> None:
        model = await self._session.get(EmailOutboxModel, message_id)
        if model is not None:
            model.sent_at = at

    def _cipher(self) -> Fernet:
        if self._fernet is None:
            configured_key = self._config.email_outbox_encryption_key
            if configured_key is None:
                configured_key = self._config.jwt_secret_key
            if configured_key is None:
                raise RuntimeError("An email outbox encryption key must be configured.")
            key_material = configured_key.get_secret_value().encode("utf-8")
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
            )
        except (
            InvalidToken,
            UnicodeDecodeError,
            json.JSONDecodeError,
            KeyError,
            TypeError,
        ):
            raise EmailOutboxPayloadDecryptionError() from None
