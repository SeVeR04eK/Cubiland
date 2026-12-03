from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Protocol
from uuid import UUID


@dataclass(frozen=True, slots=True)
class EmailDeliveryMessage:
    id: UUID
    user_id: UUID
    recipient: str
    subject: str
    body: str


class EmailOutboxRepository(Protocol):
    async def add(self, message: EmailDeliveryMessage) -> None: ...

    async def list_pending_ids(
        self,
        limit: int,
        *,
        at: datetime,
        lease: timedelta,
    ) -> list[UUID]: ...

    async def claim(
        self,
        message_id: UUID,
        *,
        lease: timedelta,
    ) -> EmailDeliveryMessage | None: ...

    async def mark_sent(self, message_id: UUID, *, at: datetime) -> None: ...
