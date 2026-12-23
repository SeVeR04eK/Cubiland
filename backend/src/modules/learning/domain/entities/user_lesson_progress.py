from dataclasses import dataclass, replace
from datetime import datetime
from enum import StrEnum
from uuid import UUID

from src.modules.learning.domain.exceptions import InvalidLessonProgressError
from src.shared.domain import UserId


class LessonProgressStatus(StrEnum):
    NOT_STARTED = "NOT_STARTED"
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"


@dataclass(frozen=True, slots=True, kw_only=True)
class UserLessonProgress:
    """A user's progress in a lesson, recorded from the moment they open it.

    A lesson without a record is ``NOT_STARTED``, so that status is never part
    of one. Progress only moves forward: a completed lesson stays completed.
    """

    id: UUID
    user_id: UserId
    lesson_id: UUID
    status: LessonProgressStatus
    # When the lesson was completed for the first time.
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime

    def __post_init__(self) -> None:
        if self.status is LessonProgressStatus.NOT_STARTED:
            raise InvalidLessonProgressError("Recorded progress is always started.")
        if self.is_completed != (self.completed_at is not None):
            raise InvalidLessonProgressError(
                "A lesson has a completion time exactly when it is completed."
            )

    @property
    def started_at(self) -> datetime:
        """When the user opened the lesson, or completed it without opening it."""
        return self.created_at

    @property
    def is_completed(self) -> bool:
        return self.status is LessonProgressStatus.COMPLETED

    def completed(self, at: datetime) -> UserLessonProgress:
        """Return the completed progress; completing it again changes nothing."""
        if self.is_completed:
            return self
        # A server clock that was set back must not move updated_at backwards.
        at = max(at, self.updated_at)
        return replace(
            self,
            status=LessonProgressStatus.COMPLETED,
            completed_at=at,
            updated_at=at,
        )
