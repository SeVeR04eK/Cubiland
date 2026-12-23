from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID, uuid4

from src.modules.learning.application.exceptions import ContentNotAvailableError
from src.modules.learning.application.unit_of_work import LearningUnitOfWork
from src.modules.learning.domain import LessonProgressStatus, UserLessonProgress
from src.shared.domain import UserId


@dataclass(frozen=True, slots=True)
class LessonProgress:
    """How far the user is in one lesson, also if they never opened it."""

    lesson_id: UUID
    status: LessonProgressStatus
    completed_at: datetime | None

    @property
    def is_completed(self) -> bool:
        return self.status is LessonProgressStatus.COMPLETED


@dataclass(frozen=True, slots=True)
class CourseProgress:
    """The user's progress in the published lessons of a course, in their order."""

    course_id: UUID
    lessons: list[LessonProgress]

    @property
    def completed_lesson_count(self) -> int:
        return sum(lesson.is_completed for lesson in self.lessons)

    @property
    def next_lesson_id(self) -> UUID | None:
        """The lesson to continue with: the first one that is not completed."""
        return next(
            (item.lesson_id for item in self.lessons if not item.is_completed), None
        )


class LearningProgressService:
    """Use cases for the authenticated user's own learning progress.

    Callers pass the ``UserId`` they authenticated, and nothing else selects
    whose progress is read or changed, so a user can reach only their own.
    """

    def __init__(self, unit_of_work: LearningUnitOfWork) -> None:
        self._unit_of_work = unit_of_work

    async def get_lesson_progress(
        self, user_id: UserId, lesson_id: UUID
    ) -> LessonProgress:
        if await self._unit_of_work.courses.get_lesson(lesson_id) is None:
            raise ContentNotAvailableError()
        progress = await self._unit_of_work.progress.get(user_id, lesson_id)
        return _lesson_progress(lesson_id, progress)

    async def get_course_progress(
        self, user_id: UserId, course_id: UUID
    ) -> CourseProgress:
        work = self._unit_of_work
        lesson_ids = await work.courses.list_lesson_ids(course_id)
        # Only a published course has visible lessons, so the course itself is
        # checked only when there are none. If it were checked first, an import
        # could archive it before the lessons are read, and the user would be
        # told that nothing is left to learn.
        if not lesson_ids and await work.courses.get_course(course_id) is None:
            raise ContentNotAvailableError()
        records = await work.progress.list_for_lessons(user_id, lesson_ids)
        by_lesson = {record.lesson_id: record for record in records}
        return CourseProgress(
            course_id,
            [
                _lesson_progress(lesson_id, by_lesson.get(lesson_id))
                for lesson_id in lesson_ids
            ],
        )

    async def start_lesson(self, user_id: UserId, lesson_id: UUID) -> LessonProgress:
        """Record that the user opened the lesson.

        Opening it again changes nothing, also after it was completed.
        """
        async with self._unit_of_work.transaction() as work:
            progress = await _started_progress(work, user_id, lesson_id)
        return _lesson_progress(lesson_id, progress)

    async def complete_lesson(self, user_id: UserId, lesson_id: UUID) -> LessonProgress:
        """Complete the lesson, however often the request is repeated.

        The lesson need not have been started: a client may have failed to
        report that, which must not keep the user from completing it.
        """
        async with self._unit_of_work.transaction() as work:
            progress = await _started_progress(work, user_id, lesson_id)
            progress = progress.completed(datetime.now(UTC))
            await work.progress.update(progress)
        return _lesson_progress(lesson_id, progress)


async def _started_progress(
    work: LearningUnitOfWork, user_id: UserId, lesson_id: UUID
) -> UserLessonProgress:
    """Return the user's progress in the lesson, locked, starting it if needed."""
    if await work.courses.get_lesson(lesson_id) is None:
        raise ContentNotAvailableError()
    now = datetime.now(UTC)
    return await work.progress.get_or_add_for_update(
        UserLessonProgress(
            id=uuid4(),
            user_id=user_id,
            lesson_id=lesson_id,
            status=LessonProgressStatus.IN_PROGRESS,
            completed_at=None,
            created_at=now,
            updated_at=now,
        )
    )


def _lesson_progress(
    lesson_id: UUID, progress: UserLessonProgress | None
) -> LessonProgress:
    if progress is None:
        return LessonProgress(
            lesson_id, LessonProgressStatus.NOT_STARTED, completed_at=None
        )
    return LessonProgress(lesson_id, progress.status, progress.completed_at)
