from dataclasses import dataclass
from datetime import datetime

from src.modules.learning.application.unit_of_work import LearningUnitOfWork
from src.modules.learning.domain import Course, CourseProgress, Lesson
from src.shared.domain import UserId

# More than there will be. The catalog is read as a whole.
_ALL_COURSES = 1000


@dataclass(frozen=True, slots=True)
class NextLesson:
    lesson: Lesson
    course: Course
    # Its place in the course.
    number: int
    lesson_count: int


@dataclass(frozen=True, slots=True)
class LearningState:
    last_lesson_at: datetime | None
    # None if the user still has to choose a course, or if nothing is left.
    next_lesson: NextLesson | None
    has_lessons_left: bool


class NextLessonService:
    """Finds out where a user goes on, for when they are not on the site.

    It is the course that the overview of the website suggests, too: the one they
    were in last, or the next one of the catalog after its end.
    """

    def __init__(self, unit_of_work: LearningUnitOfWork) -> None:
        self._unit_of_work = unit_of_work

    async def find(self, user_id: UserId, *, has_premium: bool) -> LearningState:
        work = self._unit_of_work
        records = await work.progress.list_for_user(user_id)
        last_lesson_at = max(
            (record.completed_at or record.started_at for record in records),
            default=None,
        )
        lesson_ids = await work.courses.list_lesson_ids_by_course()
        courses = [
            (course, CourseProgress.from_records(course.id, lessons, records))
            for course in await work.courses.list_courses(limit=_ALL_COURSES, offset=0)
            if (lessons := lesson_ids.get(course.id))
            and (has_premium or not course.needs_premium)
        ]
        course, progress = _to_continue(courses) or (None, None)
        lesson = None
        if progress is not None and progress.next_lesson_id is not None:
            lesson = await work.courses.get_lesson(progress.next_lesson_id)
        return LearningState(
            last_lesson_at=last_lesson_at,
            next_lesson=NextLesson(
                lesson=lesson,
                course=course,
                number=lesson_ids[course.id].index(lesson.id) + 1,
                lesson_count=len(lesson_ids[course.id]),
            )
            if course and lesson
            else None,
            has_lessons_left=any(
                progress.next_lesson_id is not None for _, progress in courses
            ),
        )


def _to_continue(
    courses: list[tuple[Course, CourseProgress]],
) -> tuple[Course, CourseProgress] | None:
    begun = [
        (at, entry)
        for entry in courses
        if (at := entry[1].last_activity_at) is not None
    ]
    if not begun:
        return None
    _, last = max(begun, key=lambda item: item[0])
    if last[1].next_lesson_id is not None:
        return last
    return next((entry for entry in courses if entry[1].next_lesson_id), None)
