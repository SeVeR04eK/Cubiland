"""Courses, their ordered sections, and the lessons in those sections.

All three are immutable values: content changes only through an import or in the
admin panel, and both replace the stored state as a whole.
"""

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from uuid import UUID

from src.modules.learning.domain.exceptions import InvalidCourseContentError
from src.modules.learning.domain.lesson_content import LessonContent

# Match the column lengths in the Learning models.
MAX_TITLE_LENGTH = 120
MAX_PUZZLE_LENGTH = 20
# The description columns are unbounded text; this rule is their only limit.
MAX_DESCRIPTION_LENGTH = 1000


class PublicationStatus(StrEnum):
    DRAFT = "DRAFT"
    PUBLISHED = "PUBLISHED"
    ARCHIVED = "ARCHIVED"


class CourseSource(StrEnum):
    """Where the content of a course is written.

    Only one place may be, or an import would undo what was changed in the panel.
    """

    FILES = "FILES"
    PANEL = "PANEL"


class SkillLevel(StrEnum):
    BEGINNER = "BEGINNER"
    INTERMEDIATE = "INTERMEDIATE"
    ADVANCED = "ADVANCED"


@dataclass(frozen=True, slots=True)
class Course:
    id: UUID
    title: str
    description: str
    puzzle: str
    skill_level: SkillLevel
    status: PublicationStatus
    position: int
    created_at: datetime
    updated_at: datetime
    # When the course was last published; kept after it is withdrawn.
    published_at: datetime | None
    source: CourseSource = CourseSource.FILES
    # Whole courses belong to Premium, never single lessons: those are done one
    # by one, so nobody could get past one that is closed to them.
    needs_premium: bool = False

    def __post_init__(self) -> None:
        _validate_id(self.id)
        _validate_text("title", self.title, MAX_TITLE_LENGTH)
        _validate_text("description", self.description, MAX_DESCRIPTION_LENGTH)
        _validate_text("puzzle", self.puzzle, MAX_PUZZLE_LENGTH)
        _validate_position(self.position)
        _validate_publication(self.status, self.published_at)


@dataclass(frozen=True, slots=True)
class CourseSection:
    """A group of lessons. Its visibility follows its course and lessons."""

    id: UUID
    course_id: UUID
    title: str
    description: str | None
    position: int
    created_at: datetime
    updated_at: datetime

    def __post_init__(self) -> None:
        _validate_id(self.id)
        _validate_text("title", self.title, MAX_TITLE_LENGTH)
        if self.description is not None:
            _validate_text("description", self.description, MAX_DESCRIPTION_LENGTH)
        _validate_position(self.position)


@dataclass(frozen=True, slots=True)
class Lesson:
    id: UUID
    section_id: UUID
    title: str
    content: LessonContent
    status: PublicationStatus
    position: int
    created_at: datetime
    updated_at: datetime
    published_at: datetime | None

    def __post_init__(self) -> None:
        _validate_id(self.id)
        _validate_text("title", self.title, MAX_TITLE_LENGTH)
        _validate_position(self.position)
        _validate_publication(self.status, self.published_at)


@dataclass(frozen=True, slots=True)
class LessonSummary:
    """A lesson without its text, for lists of lessons."""

    id: UUID
    section_id: UUID
    title: str
    position: int
    # What the reader can do afterwards.
    objective: str


def _validate_id(value: UUID) -> None:
    if value.version != 4:
        raise InvalidCourseContentError("Content ids must be UUID v4 values.")


def _validate_text(field: str, value: str, max_length: int) -> None:
    # PostgreSQL text columns cannot store NUL characters.
    if not value.strip() or len(value) > max_length or "\x00" in value:
        raise InvalidCourseContentError(f"The {field} is empty, too long or invalid.")


def _validate_position(position: int) -> None:
    if position < 1:
        raise InvalidCourseContentError("Positions start at 1.")


def _validate_publication(
    status: PublicationStatus, published_at: datetime | None
) -> None:
    if status is PublicationStatus.PUBLISHED and published_at is None:
        raise InvalidCourseContentError("Published content needs a publication time.")
