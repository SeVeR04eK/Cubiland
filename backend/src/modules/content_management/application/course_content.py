"""Course content as its author wrote it, before it is compared with storage.

Sections and lessons are ordered by their place in the tuples, so positions
cannot contradict the order in the files.
"""

from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from uuid import UUID

from src.modules.learning.domain import LessonContent, PublicationStatus, SkillLevel


@dataclass(frozen=True, slots=True)
class AuthoredLesson:
    id: UUID
    title: str
    status: PublicationStatus
    content: LessonContent


@dataclass(frozen=True, slots=True)
class AuthoredSection:
    id: UUID
    title: str
    description: str | None
    lessons: tuple[AuthoredLesson, ...]


@dataclass(frozen=True, slots=True)
class AuthoredCourse:
    id: UUID
    title: str
    description: str
    puzzle: str
    skill_level: SkillLevel
    status: PublicationStatus
    position: int
    sections: tuple[AuthoredSection, ...]
    needs_premium: bool = False


def find_problems(courses: Sequence[AuthoredCourse]) -> list[str]:
    """Check the rules that no single course, section or lesson can check."""
    if not courses:
        # Importing nothing would archive everything. An empty folder is far
        # more likely a wrong path or a broken image than a decision.
        return ["No courses found; refusing to archive all content."]

    problems = []
    ids = Counter(
        [course.id for course in courses]
        + [section.id for course in courses for section in course.sections]
        + [
            lesson.id
            for course in courses
            for section in course.sections
            for lesson in section.lessons
        ]
    )
    problems += [f"The id {id_} is used {n} times." for id_, n in ids.items() if n > 1]

    positions = Counter(course.position for course in courses)
    problems += [
        f"{n} courses have the position {position}."
        for position, n in positions.items()
        if n > 1
    ]

    problems += [
        f'Lesson "{lesson.title}" is PUBLISHED, but its course '
        f'"{course.title}" is {course.status}.'
        for course in courses
        if course.status is not PublicationStatus.PUBLISHED
        for section in course.sections
        for lesson in section.lessons
        if lesson.status is PublicationStatus.PUBLISHED
    ]
    return problems
