from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Protocol
from uuid import UUID

MAX_EMAIL_DELIVERY_ATTEMPTS = 5


@dataclass(frozen=True, slots=True)
class EmailDeliveryMessage:
    id: UUID
    user_id: UUID
    recipient: str
    subject: str
    body: str = field(repr=False)
    attempt_count: int = 0


class EmailDeliveryScheduler(Protocol):
    def schedule(self, message_id: UUID) -> None: ...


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
