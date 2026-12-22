from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from src.modules.learning.domain import LessonContent, SkillLevel


class _ResponseModel(BaseModel):
    # Built directly from the application layer's dataclasses.
    model_config = ConfigDict(from_attributes=True)


class CourseResponse(_ResponseModel):
    id: UUID
    title: str
    description: str
    puzzle: str
    skill_level: SkillLevel
    position: int
    lesson_count: int = Field(description="Number of published lessons.")
    published_at: datetime


class PaginationResponse(BaseModel):
    limit: int
    offset: int
    total: int


class CourseListResponse(BaseModel):
    items: list[CourseResponse]
    pagination: PaginationResponse


class LessonSummaryResponse(_ResponseModel):
    id: UUID
    title: str
    position: int = Field(
        description=(
            "Orders the lessons of a section. Unpublished lessons leave gaps, "
            "so it is not a lesson number."
        )
    )


class LessonListResponse(BaseModel):
    items: list[LessonSummaryResponse]


class SectionResponse(_ResponseModel):
    id: UUID
    course_id: UUID
    title: str
    description: str | None
    position: int
    lessons: list[LessonSummaryResponse]


class SectionListResponse(BaseModel):
    items: list[SectionResponse]


class LessonResponse(_ResponseModel):
    id: UUID
    course_id: UUID
    section_id: UUID
    title: str
    position: int
    content: LessonContent
    published_at: datetime
