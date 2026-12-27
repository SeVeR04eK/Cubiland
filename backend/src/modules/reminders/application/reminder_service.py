from uuid import UUID

from src.modules.reminders.application.exceptions import ReminderNotFoundError
from src.modules.reminders.application.unit_of_work import RemindersUnitOfWork
from src.modules.reminders.domain import LessonReminder, ReminderSchedule
from src.shared.clock import Clock
from src.shared.domain import UserId


class ReminderService:
    """Lets users decide when they are reminded of their next lesson."""

    def __init__(self, unit_of_work: RemindersUnitOfWork, clock: Clock) -> None:
        self._unit_of_work = unit_of_work
        self._clock = clock

    async def get(self, user_id: UserId) -> LessonReminder | None:
        return await self._unit_of_work.reminders.get(user_id)

    async def set(self, user_id: UserId, schedule: ReminderSchedule) -> LessonReminder:
        reminder = LessonReminder.create(user_id, schedule, self._clock.now())
        async with self._unit_of_work.transaction() as work:
            return await work.reminders.save(reminder)

    async def turn_off(self, user_id: UserId) -> None:
        async with self._unit_of_work.transaction() as work:
            await work.reminders.delete_for_user(user_id)

    async def stop(self, code: UUID) -> None:
        """Turn the reminders off with the code from an email, without signing in."""
        async with self._unit_of_work.transaction() as work:
            if not await work.reminders.delete(code):
                raise ReminderNotFoundError()
