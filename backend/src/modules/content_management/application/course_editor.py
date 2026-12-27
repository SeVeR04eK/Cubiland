"""Changes the courses one step at a time, as the admin panel does."""

from collections.abc import Iterable, Sequence
from dataclasses import dataclass, replace
from datetime import datetime
from typing import TypedDict
from uuid import UUID, uuid4

from src.modules.content_management.application.exceptions import (
    ContentConflictError,
    ContentNotFoundError,
)
from src.modules.content_management.application.import_service import Clock
from src.modules.content_management.application.publication import published_at
from src.modules.content_management.application.unit_of_work import (
    CourseContentUnitOfWork,
)
from src.modules.learning.domain import (
    Course,
    CourseContentRepository,
    CourseSection,
    CourseSource,
    Lesson,
    LessonContent,
    PublicationStatus,
    SkillLevel,
)


class CourseDetails(TypedDict):
    title: str
    description: str
    puzzle: str
    skill_level: SkillLevel
    needs_premium: bool


class SectionDetails(TypedDict):
    title: str
    description: str | None


class LessonDetails(TypedDict):
    title: str
    content: LessonContent


@dataclass(frozen=True, slots=True)
class ManagedSection:
    section: CourseSection
    lessons: tuple[Lesson, ...]


@dataclass(frozen=True, slots=True)
class ManagedCourse:
    """A course with everything in it, whatever its publication status."""

    course: Course
    sections: tuple[ManagedSection, ...]

    @property
    def lessons(self) -> list[Lesson]:
        return [lesson for item in self.sections for lesson in item.lessons]

    def section(self, section_id: UUID) -> ManagedSection:
        return next(item for item in self.sections if item.section.id == section_id)

    @property
    def published_lessons(self) -> list[Lesson]:
        return [
            lesson
            for lesson in self.lessons
            if lesson.status is PublicationStatus.PUBLISHED
        ]


@dataclass(frozen=True, slots=True)
class ManagedLesson:
    course: Course
    lesson: Lesson


class CourseEditor:
    """What an administrator can do with the courses.

    Every change marks its course as edited in the panel, and from then on the
    import leaves it alone. A published course always has a published lesson, so
    nobody opens an empty one. What was published once can only be archived,
    because the progress of users may refer to it.
    """

    def __init__(self, uow: CourseContentUnitOfWork, clock: Clock) -> None:
        self._uow = uow
        self._clock = clock

    async def list_courses(self) -> list[ManagedCourse]:
        async with self._uow.transaction() as work:
            return await _load(work.content)

    async def get_course(self, course_id: UUID) -> ManagedCourse:
        return _course_in(await self.list_courses(), course_id)

    async def get_lesson(self, lesson_id: UUID) -> ManagedLesson:
        course, lesson = _lesson_in(await self.list_courses(), lesson_id)
        return ManagedLesson(course.course, lesson)

    async def create_course(self, details: CourseDetails) -> ManagedCourse:
        """Add a draft behind the other courses."""
        async with self._uow.transaction() as work:
            courses = await _load_for_change(work.content)
            now = self._clock.now()
            course = Course(
                id=uuid4(),
                **details,
                status=PublicationStatus.DRAFT,
                position=_next_position(item.course for item in courses),
                created_at=now,
                updated_at=now,
                published_at=None,
                source=CourseSource.PANEL,
            )
            await work.content.save_courses([course])
        return ManagedCourse(course, ())

    async def change_course(
        self, course_id: UUID, details: CourseDetails
    ) -> ManagedCourse:
        async with self._uow.transaction() as work:
            stored = _course_in(await _load_for_change(work.content), course_id)
            changed = replace(stored.course, **details)
            if changed == stored.course:
                return stored
            return await self._save(work.content, changed)

    async def set_course_status(
        self,
        course_id: UUID,
        status: PublicationStatus,
        *,
        with_lessons: bool = False,
    ) -> ManagedCourse:
        """Publish or withdraw a course; its lessons keep their own status.

        ``with_lessons`` publishes its drafts at the same moment.
        """
        async with self._uow.transaction() as work:
            stored = _course_in(await _load_for_change(work.content), course_id)
            now = self._clock.now()
            drafts: list[Lesson] = []
            if status is PublicationStatus.PUBLISHED:
                if with_lessons:
                    drafts = [
                        _with_status(lesson, status, now)
                        for lesson in stored.lessons
                        if lesson.status is PublicationStatus.DRAFT
                    ]
                if not drafts and not stored.published_lessons:
                    raise ContentConflictError()
            if status is stored.course.status and not drafts:
                return stored
            return await self._save(
                work.content, _with_status(stored.course, status, now), lessons=drafts
            )

    async def delete_course(self, course_id: UUID) -> None:
        async with self._uow.transaction() as work:
            stored = _course_in(await _load_for_change(work.content), course_id)
            _require_never_published([stored.course, *stored.lessons])
            await work.content.delete(
                courses=[course_id],
                sections=[item.section.id for item in stored.sections],
                lessons=[lesson.id for lesson in stored.lessons],
            )

    async def create_section(
        self, course_id: UUID, details: SectionDetails
    ) -> ManagedCourse:
        """Add a section behind the others of the course."""
        async with self._uow.transaction() as work:
            stored = _course_in(await _load_for_change(work.content), course_id)
            now = self._clock.now()
            section = CourseSection(
                id=uuid4(),
                course_id=course_id,
                **details,
                position=_next_position(item.section for item in stored.sections),
                created_at=now,
                updated_at=now,
            )
            return await self._save(work.content, stored.course, sections=[section])

    async def change_section(
        self, section_id: UUID, details: SectionDetails
    ) -> ManagedCourse:
        async with self._uow.transaction() as work:
            stored = _course_of_section(
                await _load_for_change(work.content), section_id
            )
            section = stored.section(section_id).section
            changed = replace(section, **details)
            if changed == section:
                return stored
            return await self._save(work.content, stored.course, sections=[changed])

    async def order_sections(
        self, course_id: UUID, section_ids: Sequence[UUID]
    ) -> ManagedCourse:
        async with self._uow.transaction() as work:
            stored = _course_in(await _load_for_change(work.content), course_id)
            sections = {item.section.id: item.section for item in stored.sections}
            if sorted(section_ids) != sorted(sections):
                raise ContentConflictError()
            changed = [
                replace(sections[id_], position=position)
                for position, id_ in enumerate(section_ids, start=1)
                if sections[id_].position != position
            ]
            if not changed:
                return stored
            return await self._save(work.content, stored.course, sections=changed)

    async def delete_section(self, section_id: UUID) -> ManagedCourse:
        """Delete a section with its drafts."""
        async with self._uow.transaction() as work:
            stored = _course_of_section(
                await _load_for_change(work.content), section_id
            )
            lessons = stored.section(section_id).lessons
            _require_never_published(lessons)
            await work.content.delete(
                sections=[section_id], lessons=[lesson.id for lesson in lessons]
            )
            return await self._save(work.content, stored.course)

    async def create_lesson(
        self, section_id: UUID, details: LessonDetails
    ) -> ManagedLesson:
        """Add a draft behind the other lessons of the section."""
        async with self._uow.transaction() as work:
            stored = _course_of_section(
                await _load_for_change(work.content), section_id
            )
            now = self._clock.now()
            lesson = Lesson(
                id=uuid4(),
                section_id=section_id,
                **details,
                status=PublicationStatus.DRAFT,
                position=_next_position(stored.section(section_id).lessons),
                created_at=now,
                updated_at=now,
                published_at=None,
            )
            return await self._save_lesson(work.content, stored.course, lesson)

    async def change_lesson(
        self, lesson_id: UUID, details: LessonDetails, *, based_on: datetime
    ) -> ManagedLesson:
        """Replace the text of a lesson that was last changed at ``based_on``.

        If it has changed since then, the author has not seen the newer text and
        would overwrite it.
        """
        async with self._uow.transaction() as work:
            stored, lesson = _lesson_in(await _load_for_change(work.content), lesson_id)
            if lesson.updated_at != based_on:
                raise ContentConflictError()
            changed = replace(lesson, **details)
            if changed == lesson:
                return ManagedLesson(stored.course, lesson)
            return await self._save_lesson(work.content, stored.course, changed)

    async def set_lesson_status(
        self, lesson_id: UUID, status: PublicationStatus
    ) -> ManagedLesson:
        async with self._uow.transaction() as work:
            stored, lesson = _lesson_in(await _load_for_change(work.content), lesson_id)
            if status is lesson.status:
                return ManagedLesson(stored.course, lesson)
            is_course_published = stored.course.status is PublicationStatus.PUBLISHED
            if status is PublicationStatus.PUBLISHED:
                if not is_course_published:
                    raise ContentConflictError()
            elif is_course_published and stored.published_lessons == [lesson]:
                raise ContentConflictError()
            return await self._save_lesson(
                work.content,
                stored.course,
                _with_status(lesson, status, self._clock.now()),
            )

    async def order_lessons(
        self, section_id: UUID, lesson_ids: Sequence[UUID]
    ) -> ManagedCourse:
        """Put the lessons of a section in order.

        Lessons from other sections of the course can be among them, and move here.
        """
        async with self._uow.transaction() as work:
            stored = _course_of_section(
                await _load_for_change(work.content), section_id
            )
            lessons = {lesson.id: lesson for lesson in stored.lessons}
            own = {lesson.id for lesson in stored.section(section_id).lessons}
            named = set(lesson_ids)
            if (
                len(named) != len(lesson_ids)
                or not own <= named
                or not named <= lessons.keys()
            ):
                raise ContentConflictError()
            placed = [
                replace(lessons[id_], section_id=section_id, position=position)
                for position, id_ in enumerate(lesson_ids, start=1)
            ]
            changed = [lesson for lesson in placed if lesson != lessons[lesson.id]]
            if not changed:
                return stored
            return await self._save(work.content, stored.course, lessons=changed)

    async def delete_lesson(self, lesson_id: UUID) -> ManagedCourse:
        async with self._uow.transaction() as work:
            stored, lesson = _lesson_in(await _load_for_change(work.content), lesson_id)
            _require_never_published([lesson])
            await work.content.delete(lessons=[lesson_id])
            return await self._save(work.content, stored.course)

    async def _save(
        self,
        content: CourseContentRepository,
        course: Course,
        *,
        sections: Sequence[CourseSection] = (),
        lessons: Sequence[Lesson] = (),
    ) -> ManagedCourse:
        """Store changes of a course or in it, and return all of the course."""
        now = self._clock.now()
        await content.save_courses(
            [replace(course, source=CourseSource.PANEL, updated_at=now)]
        )
        await content.save_sections(
            [replace(item, updated_at=now) for item in sections]
        )
        await content.save_lessons([replace(item, updated_at=now) for item in lessons])
        return _course_in(await _load(content), course.id)

    async def _save_lesson(
        self, content: CourseContentRepository, course: Course, lesson: Lesson
    ) -> ManagedLesson:
        saved = await self._save(content, course, lessons=[lesson])
        return ManagedLesson(
            saved.course, next(item for item in saved.lessons if item.id == lesson.id)
        )


async def _load_for_change(content: CourseContentRepository) -> list[ManagedCourse]:
    # Before the first read, so that a change is checked against what another
    # administrator or an import has just stored.
    await content.lock()
    return await _load(content)


async def _load(content: CourseContentRepository) -> list[ManagedCourse]:
    lessons = sorted(await content.list_lessons(), key=_place)
    sections = [
        ManagedSection(
            section, tuple(item for item in lessons if item.section_id == section.id)
        )
        for section in sorted(await content.list_sections(), key=_place)
    ]
    return [
        ManagedCourse(
            course,
            tuple(item for item in sections if item.section.course_id == course.id),
        )
        for course in sorted(await content.list_courses(), key=_place)
    ]


def _place(item: Course | CourseSection | Lesson) -> tuple[int, UUID]:
    # Archived content can share its position with other content.
    return item.position, item.id


def _next_position(items: Iterable[Course | CourseSection | Lesson]) -> int:
    return max((item.position for item in items), default=0) + 1


def _course_in(courses: Iterable[ManagedCourse], course_id: UUID) -> ManagedCourse:
    for item in courses:
        if item.course.id == course_id:
            return item
    raise ContentNotFoundError()


def _course_of_section(
    courses: Iterable[ManagedCourse], section_id: UUID
) -> ManagedCourse:
    for item in courses:
        if any(each.section.id == section_id for each in item.sections):
            return item
    raise ContentNotFoundError()


def _lesson_in(
    courses: Iterable[ManagedCourse], lesson_id: UUID
) -> tuple[ManagedCourse, Lesson]:
    for item in courses:
        for lesson in item.lessons:
            if lesson.id == lesson_id:
                return item, lesson
    raise ContentNotFoundError()


def _with_status[T: (Course, Lesson)](
    item: T, status: PublicationStatus, now: datetime
) -> T:
    return replace(item, status=status, published_at=published_at(status, item, now))


def _require_never_published(items: Iterable[Course | Lesson]) -> None:
    if any(item.published_at is not None for item in items):
        raise ContentConflictError()
