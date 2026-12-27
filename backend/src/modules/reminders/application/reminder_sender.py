from datetime import datetime, timedelta
from uuid import UUID

import structlog

from src.modules.reminders.application.contracts import (
    Learner,
    Learners,
    ReminderEmails,
)
from src.modules.reminders.application.reminder_email import render_reminder
from src.modules.reminders.application.unit_of_work import RemindersUnitOfWork
from src.modules.reminders.domain import LessonReminder
from src.shared.clock import Clock

logger = structlog.get_logger("reminders")

# After a long pause of the server, an email at another time of the day would
# only confuse.
MAX_DELAY = timedelta(hours=3)
# As many as one run of the task has the time for. The next one goes on.
_BATCH = 500


class ReminderSender:
    """Sends the reminders whose time has come.

    Each has its own transaction, in which the email and the time of the next one
    are stored together. So a run that is interrupted sends nothing twice.
    """

    def __init__(
        self,
        unit_of_work: RemindersUnitOfWork,
        learners: Learners,
        emails: ReminderEmails,
        clock: Clock,
        frontend_url: str,
    ) -> None:
        self._unit_of_work = unit_of_work
        self._learners = learners
        self._emails = emails
        self._clock = clock
        self._frontend_url = frontend_url

    async def send_due(self) -> int:
        """Return how many emails were written."""
        now = self._clock.now()
        async with self._unit_of_work.transaction() as work:
            due = await work.reminders.list_due_ids(now, _BATCH)
        sent = 0
        for reminder_id in due:
            try:
                sent += await self._send(reminder_id, now)
            except Exception:
                # The others are still due. This one is tried again until it is late.
                logger.exception("reminder_failed", reminder_id=str(reminder_id))
        return sent

    async def _send(self, reminder_id: UUID, now: datetime) -> bool:
        async with self._unit_of_work.transaction() as work:
            reminder = await work.reminders.get_due_for_update(reminder_id, now)
            if reminder is None:
                return False
            if now - reminder.next_at > MAX_DELAY:
                await work.reminders.update(reminder.skipped(now))
                return False
            learner = await self._learners.find(reminder.user_id)
            if learner is not None:
                reminder = reminder.answered_by(learner.last_lesson_at)
            if learner is None or not _is_needed(learner, reminder, now):
                await work.reminders.update(reminder.skipped(now))
                return False
            await self._emails.queue(
                reminder.user_id, render_reminder(self._frontend_url, learner, reminder)
            )
            if reminder.is_last:
                await work.reminders.delete(reminder.id)
            else:
                await work.reminders.update(reminder.sent(now))
            return True


def _is_needed(learner: Learner, reminder: LessonReminder, now: datetime) -> bool:
    """Whether there is something to learn, and they have not done so today."""
    if not learner.has_lessons_left:
        return False
    if learner.last_lesson_at is None:
        return True
    local = reminder.schedule.local
    return local(learner.last_lesson_at).date() != local(now).date()
