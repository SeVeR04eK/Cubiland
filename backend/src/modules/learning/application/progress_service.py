from datetime import UTC, datetime, tzinfo
from uuid import UUID, uuid4

from src.modules.learning.application.exceptions import (
    ContentNotAvailableError,
    LessonLockedError,
    PremiumNeededError,
)
from src.modules.learning.application.unit_of_work import LearningUnitOfWork
from src.modules.learning.domain import (
    CourseProgress,
    LearningStreak,
    LessonProgress,
    LessonProgressStatus,
    UserLessonProgress,
)
from src.shared.domain import UserId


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
        return await _lesson_progress(self._unit_of_work, user_id, lesson_id)

    async def get_course_progress(
        self, user_id: UserId, course_id: UUID
    ) -> CourseProgress:
        work = self._unit_of_work
        progress = await _course_progress(work, user_id, course_id)
        # Only a published course has visible lessons, so the course itself is
        # checked only when there are none. If it were checked first, an import
        # could archive it before the lessons are read, and the user would be
        # told that nothing is left to learn.
        if not progress.lessons and await work.courses.get_course(course_id) is None:
            raise ContentNotAvailableError()
        return progress

    async def list_course_progress(self, user_id: UserId) -> list[CourseProgress]:
        """The progress in every published course that has lessons."""
        work = self._unit_of_work
        lesson_ids = await work.courses.list_lesson_ids_by_course()
        records = await work.progress.list_for_user(user_id)
        return [
            CourseProgress.from_records(course_id, lessons, records)
            for course_id, lessons in lesson_ids.items()
        ]

    async def get_streak(self, user_id: UserId, time_zone: tzinfo) -> LearningStreak:
        # Lessons that were withdrawn count too: the user did learn on that day.
        records = await self._unit_of_work.progress.list_for_user(user_id)
        return LearningStreak.from_records(records, datetime.now(UTC), time_zone)

    async def start_lesson(
        self, user_id: UserId, lesson_id: UUID, *, has_premium: bool
    ) -> LessonProgress:
        """Record that the user opened the lesson, unless it is locked.

        Opening it again changes nothing, also after it was completed.
        """
        async with self._unit_of_work.transaction() as work:
            await _require_open(work, lesson_id, has_premium)
            record = await _started_record(work, user_id, lesson_id)
        return _unlocked_progress(record)

    async def complete_lesson(
        self, user_id: UserId, lesson_id: UUID, *, has_premium: bool
    ) -> LessonProgress:
        """Complete the lesson, however often the request is repeated.

        The lesson must not be locked, but it need not have been started: a
        client may have failed to report that, which must not keep the user
        from completing it.
        """
        async with self._unit_of_work.transaction() as work:
            await _require_open(work, lesson_id, has_premium)
            record = await _started_record(work, user_id, lesson_id)
            record = record.completed(datetime.now(UTC))
            await work.progress.update(record)
        return _unlocked_progress(record)


async def _course_progress(
    work: LearningUnitOfWork, user_id: UserId, course_id: UUID
) -> CourseProgress:
    lesson_ids = await work.courses.list_lesson_ids(course_id)
    records = await work.progress.list_for_lessons(user_id, lesson_ids)
    return CourseProgress.from_records(course_id, lesson_ids, records)


async def _lesson_progress(
    work: LearningUnitOfWork, user_id: UserId, lesson_id: UUID
) -> LessonProgress:
    course_id = await work.courses.get_lesson_course_id(lesson_id)
    if course_id is None:
        raise ContentNotAvailableError()
    # The other lessons of the course decide whether this one is locked.
    course = await _course_progress(work, user_id, course_id)
    for lesson in course.lessons:
        if lesson.lesson_id == lesson_id:
            return lesson
    # The lesson was withdrawn between the two reads.
    raise ContentNotAvailableError()


async def _require_open(
    work: LearningUnitOfWork, lesson_id: UUID, has_premium: bool
) -> None:
    """Refuse a lesson that belongs to Premium to someone without it."""
    if has_premium:
        return
    course_id = await work.courses.get_lesson_course_id(lesson_id)
    course = await work.courses.get_course(course_id) if course_id else None
    if course is not None and course.needs_premium:
        raise PremiumNeededError()


async def _started_record(
    work: LearningUnitOfWork, user_id: UserId, lesson_id: UUID
) -> UserLessonProgress:
    """Return the user's record of the lesson for an update, adding it if needed."""
    # Needs no database lock: completions are never taken back, so a lesson
    # that is open now cannot become locked by another request of this user.
    lesson = await _lesson_progress(work, user_id, lesson_id)
    if lesson.is_locked:
        raise LessonLockedError()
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


def _unlocked_progress(record: UserLessonProgress) -> LessonProgress:
    return LessonProgress(
        record.lesson_id,
        record.status,
        record.started_at,
        record.completed_at,
        is_locked=False,
    )
