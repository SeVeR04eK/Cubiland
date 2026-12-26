from collections.abc import Sequence
from typing import Protocol
from uuid import UUID

from src.modules.learning.domain.entities import (
    Course,
    CourseSection,
    Lesson,
    LessonSummary,
)


class PublishedCourseRepository(Protocol):
    """The course content that learners may see.

    A lesson is visible when both it and its course are published. A section
    has no status of its own: it is visible while it has a visible lesson, so
    sections removed from the content files disappear with their lessons.

    It is separate from ``CourseContentRepository``, so that code serving
    learners has no method that could return unpublished content.
    """

    async def list_courses(self, *, limit: int, offset: int) -> list[Course]: ...

    async def count_courses(self) -> int: ...

    async def get_course(self, course_id: UUID) -> Course | None: ...

    async def count_lessons(self, course_id: UUID) -> int: ...

    async def list_sections(self, course_ids: Sequence[UUID]) -> list[CourseSection]:
        """Visible sections of the courses, ordered within each course."""
        ...

    async def get_section(self, section_id: UUID) -> CourseSection | None: ...

    async def list_lessons(self, section_ids: Sequence[UUID]) -> list[LessonSummary]:
        """Visible lessons of the sections, ordered within each section."""
        ...

    async def list_lesson_ids(self, course_id: UUID) -> list[UUID]:
        """Visible lessons of the whole course, in the order learners take them."""
        ...

    async def list_lesson_ids_by_course(self) -> dict[UUID, list[UUID]]:
        """The same for every course that has any, in the order of the catalog."""
        ...

    async def get_lesson(self, lesson_id: UUID) -> Lesson | None: ...

    async def get_lesson_course_id(self, lesson_id: UUID) -> UUID | None: ...
