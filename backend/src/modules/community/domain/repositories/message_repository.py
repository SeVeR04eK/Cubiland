from datetime import datetime
from typing import Protocol
from uuid import UUID

from src.modules.community.domain.entities import Message, Room


class MessageRepository(Protocol):
    """Lists and counts only messages of users whose profile others see."""

    async def list_newest(
        self, room: Room, *, limit: int, offset: int
    ) -> list[Message]:
        """The newest first."""
        ...

    async def count(self, room: Room) -> int: ...

    async def get(self, message_id: UUID) -> Message | None: ...

    async def add(self, message: Message) -> None: ...

    async def delete(self, message_id: UUID) -> None: ...

    async def delete_before(self, moment: datetime) -> int:
        """Delete what is older, and return how many there were."""
        ...
