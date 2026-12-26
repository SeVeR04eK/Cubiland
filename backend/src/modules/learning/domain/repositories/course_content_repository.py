from collections.abc import Sequence
from typing import Protocol
from uuid import UUID

from src.modules.learning.domain.entities import Course, CourseSection, Lesson


class CourseContentRepository(Protocol):
    """All stored course content, whatever its publication status.

    It is for managing content. User-facing reads go through the
    ``PublishedCourseRepository``, which returns only published content.

    Only what no user has ever seen may be deleted: their progress refers to
    lessons, so content that is no longer offered is archived.
    """

    async def lock(self) -> None:
        """Block other content writers until the transaction ends."""
        ...

    async def list_courses(self) -> list[Course]: ...

    async def list_sections(self) -> list[CourseSection]: ...

    async def list_lessons(self) -> list[Lesson]: ...

    async def save_courses(self, courses: Sequence[Course]) -> None:
        """Insert or replace courses by id. The same holds for the others."""
        ...

    async def save_sections(self, sections: Sequence[CourseSection]) -> None: ...

    async def save_lessons(self, lessons: Sequence[Lesson]) -> None: ...

    async def delete(
        self,
        *,
        courses: Sequence[UUID] = (),
        sections: Sequence[UUID] = (),
        lessons: Sequence[UUID] = (),
    ) -> None:
        """Delete rows by id. A course or section must have nothing left in it."""
        ...
