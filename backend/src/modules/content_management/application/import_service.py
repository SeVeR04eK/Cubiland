from collections.abc import Collection, Iterable, Iterator, Sequence
from dataclasses import dataclass, field, replace
from datetime import datetime
from typing import Protocol
from uuid import UUID

from src.modules.content_management.application.course_content import (
    AuthoredCourse,
    find_problems,
)
from src.modules.content_management.application.exceptions import (
    InvalidCourseFilesError,
)
from src.modules.content_management.application.publication import published_at
from src.modules.content_management.application.unit_of_work import (
    CourseContentUnitOfWork,
)
from src.modules.learning.domain import (
    Course,
    CourseSection,
    CourseSource,
    Lesson,
    PublicationStatus,
)


class Clock(Protocol):
    def now(self) -> datetime: ...


@dataclass(slots=True)
class ImportReport:
    """What an import did, as readable names such as ``lesson "Notation"``."""

    created: list[str] = field(default_factory=list)
    updated: list[str] = field(default_factory=list)
    archived: list[str] = field(default_factory=list)
    # Courses that are edited in the admin panel.
    kept: list[str] = field(default_factory=list)
    unchanged: int = 0


class CourseImportService:
    """Makes the stored course content match the authored content.

    Rows are matched by id, so an import can be repeated: unchanged content is
    not written again. Nothing is ever deleted. Courses and lessons missing
    from the authored content are archived, which hides them from learners but
    keeps the progress that refers to them, and adding them back under the same
    id restores them. A missing section stays stored and is hidden because it
    has no published lessons left.

    A course that is edited in the admin panel is left alone with all that is in
    it, or an import would undo the work of its editors.
    """

    def __init__(self, uow: CourseContentUnitOfWork, clock: Clock) -> None:
        self._uow = uow
        self._clock = clock

    async def import_courses(
        self, authored: Sequence[AuthoredCourse], *, reset: Collection[UUID] = ()
    ) -> ImportReport:
        """Import the courses, also over what the panel changed in those to reset."""
        problems = find_problems(authored)
        problems += [
            f"There is no course with the id {id_} to reset."
            for id_ in reset
            if id_ not in {course.id for course in authored}
        ]
        if problems:
            raise InvalidCourseFilesError(problems)

        report = ImportReport()
        async with self._uow.transaction() as work:
            # Taken before the first read, so that a concurrent import is
            # compared with the result of this one.
            await work.content.lock()
            all_courses = await work.content.list_courses()
            kept = {
                item.id
                for item in all_courses
                if item.source is CourseSource.PANEL and item.id not in reset
            }
            report.kept += [
                f'course "{item.title}"' for item in all_courses if item.id in kept
            ]
            authored = [item for item in authored if item.id not in kept]
            all_sections = await work.content.list_sections()
            all_lessons = await work.content.list_lessons()
            stored_courses = {
                item.id: item for item in all_courses if item.id not in kept
            }
            stored_sections = {
                item.id: item for item in all_sections if item.course_id not in kept
            }
            stored_lessons = {
                item.id: item
                for item in all_lessons
                if item.section_id in stored_sections
            }
            # Storing them would take them out of the course of the panel.
            taken = {item.id for item in all_sections} - stored_sections.keys()
            taken |= {item.id for item in all_lessons} - stored_lessons.keys()
            if problems := [
                f"The id {id_} belongs to a course that is edited in the admin panel."
                for id_ in _content_ids(authored)
                if id_ in taken
            ]:
                raise InvalidCourseFilesError(problems)
            now = self._clock.now()

            courses = [
                _course(item, stored_courses.get(item.id), now) for item in authored
            ]
            sections = [
                CourseSection(
                    id=section.id,
                    course_id=course.id,
                    title=section.title,
                    description=section.description,
                    position=position,
                    **_timestamps(stored_sections.get(section.id), now),
                )
                for course in authored
                for position, section in enumerate(course.sections, start=1)
            ]
            lessons = [
                Lesson(
                    id=lesson.id,
                    section_id=section.id,
                    title=lesson.title,
                    content=lesson.content,
                    status=lesson.status,
                    position=position,
                    published_at=published_at(
                        lesson.status, stored_lessons.get(lesson.id), now
                    ),
                    **_timestamps(stored_lessons.get(lesson.id), now),
                )
                for course in authored
                for section in course.sections
                for position, lesson in enumerate(section.lessons, start=1)
            ]

            await work.content.save_courses(
                _changed("course", courses, stored_courses, now, report)
                + _archived("course", courses, stored_courses, now, report)
            )
            await work.content.save_sections(
                _changed("section", sections, stored_sections, now, report)
            )
            await work.content.save_lessons(
                _changed("lesson", lessons, stored_lessons, now, report)
                + _archived("lesson", lessons, stored_lessons, now, report)
            )
        return report


def _content_ids(courses: Sequence[AuthoredCourse]) -> Iterator[UUID]:
    for course in courses:
        for section in course.sections:
            yield section.id
            for lesson in section.lessons:
                yield lesson.id


def _course(item: AuthoredCourse, stored: Course | None, now: datetime) -> Course:
    return Course(
        id=item.id,
        title=item.title,
        description=item.description,
        puzzle=item.puzzle,
        skill_level=item.skill_level,
        status=item.status,
        position=item.position,
        published_at=published_at(item.status, stored, now),
        source=CourseSource.FILES,
        needs_premium=item.needs_premium,
        **_timestamps(stored, now),
    )


def _timestamps(
    stored: Course | CourseSection | Lesson | None, now: datetime
) -> dict[str, datetime]:
    # Stored content keeps its updated_at here, so that comparing it with the
    # authored state shows only real changes; _changed then moves it forward.
    if stored is None:
        return {"created_at": now, "updated_at": now}
    return {"created_at": stored.created_at, "updated_at": stored.updated_at}


def _changed[T: (Course, CourseSection, Lesson)](
    kind: str,
    authored: Iterable[T],
    stored: dict[UUID, T],
    now: datetime,
    report: ImportReport,
) -> list[T]:
    changed: list[T] = []
    for item in authored:
        before = stored.get(item.id)
        if before is None:
            report.created.append(f'{kind} "{item.title}"')
            changed.append(item)
        elif item != before:
            report.updated.append(f'{kind} "{item.title}"')
            changed.append(replace(item, updated_at=now))
        else:
            report.unchanged += 1
    return changed


def _archived[T: (Course, Lesson)](
    kind: str,
    authored: Iterable[T],
    stored: dict[UUID, T],
    now: datetime,
    report: ImportReport,
) -> list[T]:
    kept = {item.id for item in authored}
    archived: list[T] = []
    for item in stored.values():
        if item.id not in kept and item.status is not PublicationStatus.ARCHIVED:
            report.archived.append(f'{kind} "{item.title}"')
            archived.append(
                replace(item, status=PublicationStatus.ARCHIVED, updated_at=now)
            )
    return archived
