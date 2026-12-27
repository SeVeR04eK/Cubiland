from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Protocol, Self
from uuid import UUID, uuid4

from src.modules.identity.domain.value_objects.email import Email
from src.shared.domain import UserId

MAX_EMAIL_DELIVERY_ATTEMPTS = 5


@dataclass(frozen=True, slots=True)
class EmailText:
    subject: str
    body: str


@dataclass(frozen=True, slots=True)
class EmailDeliveryMessage:
    id: UUID
    user_id: UUID
    recipient: str
    subject: str
    body: str = field(repr=False)
    attempt_count: int = 0
    # Only for emails that the recipient can do without.
    unsubscribe_url: str | None = field(default=None, repr=False)

    @classmethod
    def create(
        cls,
        user_id: UserId,
        recipient: Email,
        text: EmailText,
        unsubscribe_url: str | None = None,
    ) -> Self:
        return cls(
            id=uuid4(),
            user_id=user_id.value,
            recipient=recipient.value,
            subject=text.subject,
            body=text.body,
            unsubscribe_url=unsubscribe_url,
        )


class EmailOutboxRepository(Protocol):
    async def add(self, message: EmailDeliveryMessage) -> None: ...

    async def list_pending_ids(
        self,
        limit: int,
        *,
        at: datetime,
    ) -> list[UUID]: ...

    async def claim(
        self,
        message_id: UUID,
        *,
        at: datetime,
        lease: timedelta,
        lease_token: UUID,
    ) -> EmailDeliveryMessage | None: ...

    async def mark_sent(
        self, message_id: UUID, *, at: datetime, lease_token: UUID
    ) -> bool: ...

    async def record_failure(
        self,
        message_id: UUID,
        *,
        at: datetime,
        lease_token: UUID,
        next_attempt_at: datetime | None,
        error_code: str,
    ) -> bool: ...

    async def delete_finished(
        self, *, sent_before: datetime, failed_before: datetime
    ) -> int:
        """Delete emails that nobody will send again; return how many."""
        ...
