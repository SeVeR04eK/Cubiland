"""How far a user is in a course, derived from their progress in its lessons."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Self
from uuid import UUID

from src.modules.learning.domain.entities.user_lesson_progress import (
    LessonProgressStatus,
    UserLessonProgress,
)


@dataclass(frozen=True, slots=True)
class LessonProgress:
    """How far the user is in one lesson, also if they never opened it."""

    lesson_id: UUID
    status: LessonProgressStatus
    started_at: datetime | None
    completed_at: datetime | None
    # An earlier lesson of the course must be completed first.
    is_locked: bool


@dataclass(frozen=True, slots=True)
class CourseProgress:
    """The user's progress in the visible lessons of a course, in their order.

    Users take the lessons one by one, so only two kinds are open to them: the
    lessons they have completed and the next one. That also holds when lessons
    are added later: a new one between completed lessons becomes the next one,
    and the completed ones stay open.
    """

    course_id: UUID
    lessons: list[LessonProgress]
    # The first lesson that is not completed.
    next_lesson_id: UUID | None

    @classmethod
    def from_records(
        cls,
        course_id: UUID,
        lesson_ids: Sequence[UUID],
        records: Sequence[UserLessonProgress],
    ) -> Self:
        by_lesson = {record.lesson_id: record for record in records}
        completed = {record.lesson_id for record in records if record.is_completed}
        next_lesson_id = next((i for i in lesson_ids if i not in completed), None)
        lessons = []
        for lesson_id in lesson_ids:
            record = by_lesson.get(lesson_id)
            lessons.append(
                LessonProgress(
                    lesson_id,
                    record.status if record else LessonProgressStatus.NOT_STARTED,
                    record.started_at if record else None,
                    record.completed_at if record else None,
                    is_locked=lesson_id not in completed
                    and lesson_id != next_lesson_id,
                )
            )
        return cls(course_id, lessons, next_lesson_id)

    @property
    def last_activity_at(self) -> datetime | None:
        """When the user last opened a lesson for the first time or completed one."""
        moments = [
            moment
            for lesson in self.lessons
            for moment in (lesson.started_at, lesson.completed_at)
            if moment is not None
        ]
        return max(moments, default=None)

    @property
    def completed_lesson_count(self) -> int:
        return sum(
            lesson.status is LessonProgressStatus.COMPLETED for lesson in self.lessons
        )
