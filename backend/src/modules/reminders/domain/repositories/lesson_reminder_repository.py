from datetime import datetime
from typing import Protocol
from uuid import UUID

from src.modules.reminders.domain.entities import LessonReminder
from src.shared.domain import UserId


class LessonReminderRepository(Protocol):
    async def get(self, user_id: UserId) -> LessonReminder | None: ...

    async def save(self, reminder: LessonReminder) -> LessonReminder:
        """Store the reminder in place of the user's old one, which keeps its id.

        So the link in an email that was sent before still stops the reminders.
        """
        ...

    async def update(self, reminder: LessonReminder) -> None: ...

    async def delete(self, reminder_id: UUID) -> bool:
        """Return whether there was one."""
        ...

    async def delete_for_user(self, user_id: UserId) -> None: ...

    async def list_due_ids(self, at: datetime, limit: int) -> list[UUID]: ...

    async def get_due_for_update(
        self, reminder_id: UUID, at: datetime
    ) -> LessonReminder | None:
        """None if it is not due any more, or if another task has it."""
        ...
