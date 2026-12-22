from datetime import datetime
from typing import Self
from uuid import UUID

from pydantic import BaseModel, Field

from src.modules.learning.application.course_service import (
    CourseOverview,
    LessonInCourse,
    SectionOutline,
)
from src.modules.learning.domain import Lesson, LessonContent, SkillLevel


class CourseResponse(BaseModel):
    id: UUID
    title: str
    description: str
    puzzle: str
    skill_level: SkillLevel
    position: int
    lesson_count: int = Field(description="Number of published lessons.")
    published_at: datetime

    @classmethod
    def from_overview(cls, overview: CourseOverview) -> Self:
        course = overview.course
        return cls(
            id=course.id,
            title=course.title,
            description=course.description,
            puzzle=course.puzzle,
            skill_level=course.skill_level,
            position=course.position,
            lesson_count=overview.lesson_count,
            published_at=_publication_time(course.published_at),
        )


class PaginationResponse(BaseModel):
    limit: int
    offset: int
    total: int


class CourseListResponse(BaseModel):
    items: list[CourseResponse]
    pagination: PaginationResponse


class LessonSummaryResponse(BaseModel):
    id: UUID
    title: str
    position: int = Field(
        description=(
            "Orders the lessons of a section. Unpublished lessons leave gaps, "
            "so it is not a lesson number."
        )
    )

    @classmethod
    def from_lesson(cls, lesson: Lesson) -> Self:
        return cls(id=lesson.id, title=lesson.title, position=lesson.position)


class LessonListResponse(BaseModel):
    items: list[LessonSummaryResponse]


class SectionResponse(BaseModel):
    id: UUID
    course_id: UUID
    title: str
    description: str | None
    position: int
    lessons: list[LessonSummaryResponse]

    @classmethod
    def from_outline(cls, outline: SectionOutline) -> Self:
        section = outline.section
        return cls(
            id=section.id,
            course_id=section.course_id,
            title=section.title,
            description=section.description,
            position=section.position,
            lessons=[
                LessonSummaryResponse.from_lesson(lesson) for lesson in outline.lessons
            ],
        )


class SectionListResponse(BaseModel):
    items: list[SectionResponse]


class LessonResponse(BaseModel):
    id: UUID
    course_id: UUID
    section_id: UUID
    title: str
    position: int
    content: LessonContent
    published_at: datetime

    @classmethod
    def from_lesson(cls, result: LessonInCourse) -> Self:
        lesson = result.lesson
        return cls(
            id=lesson.id,
            course_id=result.course_id,
            section_id=lesson.section_id,
            title=lesson.title,
            position=lesson.position,
            content=lesson.content,
            published_at=_publication_time(lesson.published_at),
        )


def _publication_time(value: datetime | None) -> datetime:
    if value is None:
        # The entities refuse to be published without a publication time.
        raise RuntimeError("Published content has no publication time.")
    return value
