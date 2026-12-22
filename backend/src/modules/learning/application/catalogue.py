"""What learners can read: published content only."""

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from uuid import UUID

from src.modules.learning.domain import LessonContent, SkillLevel


@dataclass(frozen=True, slots=True)
class PublishedCourse:
    id: UUID
    title: str
    description: str
    puzzle: str
    skill_level: SkillLevel
    position: int
    lesson_count: int
    published_at: datetime


@dataclass(frozen=True, slots=True)
class PublishedLessonSummary:
    id: UUID
    title: str
    position: int


@dataclass(frozen=True, slots=True)
class PublishedSection:
    id: UUID
    course_id: UUID
    title: str
    description: str | None
    position: int
    lessons: tuple[PublishedLessonSummary, ...]


@dataclass(frozen=True, slots=True)
class PublishedLesson:
    id: UUID
    course_id: UUID
    section_id: UUID
    title: str
    position: int
    content: LessonContent
    published_at: datetime


@dataclass(frozen=True, slots=True)
class CoursePage:
    items: tuple[PublishedCourse, ...]
    total: int


class CourseCatalogue(Protocol):
    """Reads that leave out everything learners must not see.

    A lesson is visible when both it and its course are published. A section
    has no status of its own: it is visible while it has a visible lesson, so
    sections removed from the content files disappear with their lessons.
    """

    async def list_courses(self, *, limit: int, offset: int) -> CoursePage: ...

    async def get_course(self, course_id: UUID) -> PublishedCourse | None: ...

    async def list_sections(self, course_id: UUID) -> list[PublishedSection]: ...

    async def list_section_lessons(
        self, section_id: UUID
    ) -> list[PublishedLessonSummary]: ...

    async def get_lesson(self, lesson_id: UUID) -> PublishedLesson | None: ...
