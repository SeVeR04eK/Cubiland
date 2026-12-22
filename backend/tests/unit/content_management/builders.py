from uuid import UUID, uuid4

from src.modules.content_management.application.course_content import (
    AuthoredCourse,
    AuthoredLesson,
    AuthoredSection,
)
from src.modules.learning.domain import LessonContent, PublicationStatus, SkillLevel


def content(text: str = "Text.") -> LessonContent:
    return LessonContent.model_validate(
        {
            "version": 1,
            "objective": "Learn something.",
            "blocks": [{"type": "paragraph", "text": text}],
        }
    )


def lesson(
    title: str = "Notation",
    *,
    lesson_id: UUID | None = None,
    status: PublicationStatus = PublicationStatus.PUBLISHED,
    text: str = "Text.",
) -> AuthoredLesson:
    return AuthoredLesson(
        id=lesson_id or uuid4(), title=title, status=status, content=content(text)
    )


def section(
    *lessons: AuthoredLesson,
    title: str = "First layer",
    section_id: UUID | None = None,
) -> AuthoredSection:
    return AuthoredSection(
        id=section_id or uuid4(), title=title, description=None, lessons=lessons
    )


def course(
    *sections: AuthoredSection,
    title: str = "Beginner 3×3×3",
    course_id: UUID | None = None,
    status: PublicationStatus = PublicationStatus.PUBLISHED,
    position: int = 1,
) -> AuthoredCourse:
    return AuthoredCourse(
        id=course_id or uuid4(),
        title=title,
        description="The layer-by-layer method.",
        puzzle="3×3×3",
        skill_level=SkillLevel.BEGINNER,
        status=status,
        position=position,
        sections=sections,
    )
