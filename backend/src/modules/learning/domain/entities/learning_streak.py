"""On how many days in a row a user has been learning."""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, timedelta, tzinfo
from typing import Self

from src.modules.learning.domain.entities.user_lesson_progress import (
    UserLessonProgress,
)


@dataclass(frozen=True, slots=True)
class LearningStreak:
    """The days in a row, up to now, on which the user started or completed a lesson.

    A streak that reaches only until yesterday still stands: the user has the
    rest of today to continue it.
    """

    day_count: int
    includes_today: bool

    @classmethod
    def from_records(
        cls,
        records: Iterable[UserLessonProgress],
        now: datetime,
        time_zone: tzinfo,
    ) -> Self:
        """Derive the streak. ``time_zone`` decides where one day ends."""
        learning_days = {
            moment.astimezone(time_zone).date()
            for record in records
            for moment in (record.started_at, record.completed_at)
            if moment is not None
        }
        today = now.astimezone(time_zone).date()
        includes_today = today in learning_days
        day = today if includes_today else today - timedelta(days=1)
        day_count = 0
        while day in learning_days:
            day_count += 1
            day -= timedelta(days=1)
        return cls(day_count, includes_today)
