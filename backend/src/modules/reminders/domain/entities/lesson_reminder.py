from collections.abc import Collection
from dataclasses import dataclass, replace
from datetime import UTC, datetime, time, timedelta
from typing import Self
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from src.modules.reminders.domain.exceptions import InvalidReminderError
from src.shared.domain import UserId

# Someone who has not come back after this many emails does not want them.
MAX_UNANSWERED = 5


@dataclass(frozen=True, slots=True)
class ReminderSchedule:
    """On which days and when an email is to come, in the time of its reader."""

    # As in ISO 8601, from 1 for Monday to 7 for Sunday.
    weekdays: frozenset[int]
    at: time
    time_zone: str

    def __post_init__(self) -> None:
        if not self.weekdays or not self.weekdays <= set(range(1, 8)):
            raise InvalidReminderError("A reminder needs days from 1 to 7.")
        if self.at != time(self.at.hour, self.at.minute):
            raise InvalidReminderError("The time has only hours and minutes.")

    @classmethod
    def of(cls, weekdays: Collection[int], at: time, time_zone: str) -> Self:
        return cls(frozenset(weekdays), at, time_zone)

    def local(self, moment: datetime) -> datetime:
        return moment.astimezone(ZoneInfo(self.time_zone))

    def next_after(self, moment: datetime) -> datetime:
        """The first moment later than this one, in UTC.

        A time that the clocks skip in spring comes an hour later on that day.
        """
        today = self.local(moment).date()
        # Up to a week later, on the same day of the week.
        for days in range(8):
            day = today + timedelta(days=days)
            local = datetime.combine(day, self.at, ZoneInfo(self.time_zone))
            if day.isoweekday() in self.weekdays and local.astimezone(UTC) > moment:
                return local.astimezone(UTC)
        raise AssertionError("Every week has the day.")


@dataclass(frozen=True, slots=True, kw_only=True)
class LessonReminder:
    """What a user wants to be reminded of. Without it, nobody gets an email."""

    # Also the code in the emails that stops them, because nobody can guess it.
    id: UUID
    user_id: UserId
    schedule: ReminderSchedule
    next_at: datetime
    last_sent_at: datetime | None = None
    # Emails since the last lesson.
    unanswered_count: int = 0

    @classmethod
    def create(cls, user_id: UserId, schedule: ReminderSchedule, now: datetime) -> Self:
        return cls(
            id=uuid4(),
            user_id=user_id,
            schedule=schedule,
            next_at=schedule.next_after(now),
        )

    @property
    def is_last(self) -> bool:
        """Whether the next email is the last one without a lesson."""
        return self.unanswered_count + 1 >= MAX_UNANSWERED

    def answered_by(self, last_lesson_at: datetime | None) -> Self:
        """Begin to count anew if there was a lesson since the last email."""
        if last_lesson_at is None:
            return self
        if self.last_sent_at is not None and last_lesson_at <= self.last_sent_at:
            return self
        return replace(self, unanswered_count=0)

    def skipped(self, now: datetime) -> Self:
        return replace(self, next_at=self.schedule.next_after(now))

    def sent(self, now: datetime) -> Self:
        return replace(
            self.skipped(now),
            last_sent_at=now,
            unanswered_count=self.unanswered_count + 1,
        )
