from datetime import datetime
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from src.modules.learning.application.course_service import (
    CourseOutline,
    CourseOverview,
    LessonInCourse,
    LessonVideo,
    SectionOutline,
)
from src.modules.learning.domain import (
    CourseProgress,
    LearningStreak,
    LessonProgress,
    LessonProgressStatus,
    LessonSummary,
    SkillLevel,
)


class CourseResponse(BaseModel):
    id: UUID
    title: str
    description: str
    puzzle: str
    skill_level: SkillLevel
    position: int
    lesson_count: int = Field(description="Number of published lessons.")
    published_at: datetime
    needs_premium: bool = Field(
        description=(
            "Whether its lessons belong to Premium. While Premium is switched off, "
            "everyone can open them."
        )
    )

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
            needs_premium=course.needs_premium,
        )


class PaginationResponse(BaseModel):
    limit: int
    offset: int
    total: int


class LessonSummaryResponse(BaseModel):
    id: UUID
    title: str
    position: int = Field(
        description=(
            "Orders the lessons of a section. Unpublished lessons leave gaps, "
            "so it is not a lesson number."
        )
    )
    objective: str = Field(description="What the learner can do after the lesson.")

    @classmethod
    def from_lesson(cls, lesson: LessonSummary) -> Self:
        return cls(
            id=lesson.id,
            title=lesson.title,
            position=lesson.position,
            objective=lesson.objective,
        )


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


class CourseOutlineResponse(CourseResponse):
    sections: list[SectionResponse]

    @classmethod
    def from_outline(cls, outline: CourseOutline) -> Self:
        course = CourseResponse.from_overview(
            CourseOverview(outline.course, outline.lesson_count)
        )
        return cls(
            **course.model_dump(),
            sections=[SectionResponse.from_outline(item) for item in outline.sections],
        )


class CourseListResponse(BaseModel):
    items: list[CourseOutlineResponse]
    pagination: PaginationResponse


class _ContentResponse(BaseModel):
    # Read from the domain's content blocks. They are described again here, so
    # that the stored format can change without changing the API.
    model_config = ConfigDict(from_attributes=True)


class HeadingBlockResponse(_ContentResponse):
    type: Literal["heading"]
    text: str


class ParagraphBlockResponse(_ContentResponse):
    type: Literal["paragraph"]
    text: str


class ListBlockResponse(_ContentResponse):
    type: Literal["list"]
    style: Literal["ordered", "unordered"]
    items: list[str]


class MovesBlockResponse(_ContentResponse):
    type: Literal["moves"]
    notation: str = Field(examples=["R U R' U'"])
    description: str


class ImageBlockResponse(_ContentResponse):
    type: Literal["image"]
    src: str = Field(description="Static path of the frontend, below /lessons/.")
    alt: str
    caption: str | None


class PracticeBlockResponse(_ContentResponse):
    type: Literal["practice"]
    text: str
    needs_scramble: bool = Field(
        description="False if the exercise begins with a solved cube."
    )


type ContentBlockResponse = Annotated[
    HeadingBlockResponse
    | ParagraphBlockResponse
    | ListBlockResponse
    | MovesBlockResponse
    | ImageBlockResponse
    | PracticeBlockResponse,
    Field(discriminator="type"),
]


type VideoSceneResponse = Annotated[
    ParagraphBlockResponse | MovesBlockResponse | ImageBlockResponse,
    Field(discriminator="type"),
]


class LessonContentResponse(_ContentResponse):
    version: Literal[1]
    objective: str = Field(description="What the learner can do after the lesson.")
    blocks: list[ContentBlockResponse]


class VideoPartResponse(_ContentResponse):
    title: str
    scenes: list[VideoSceneResponse] = Field(
        description="What is shown one after the other. A paragraph is one caption."
    )


class LessonVideoResponse(_ContentResponse):
    """The script of a video, which the client plays on a cube."""

    lesson_id: UUID
    title: str
    parts: list[VideoPartResponse]

    @classmethod
    def from_video(cls, video: LessonVideo) -> Self:
        return cls(
            lesson_id=video.lesson.id,
            title=video.lesson.title,
            parts=[VideoPartResponse.model_validate(part) for part in video.parts],
        )


class LessonResponse(BaseModel):
    id: UUID
    course_id: UUID
    section_id: UUID
    title: str
    position: int
    content: LessonContentResponse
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
            content=LessonContentResponse.model_validate(lesson.content),
            published_at=_publication_time(lesson.published_at),
        )


class LessonProgressResponse(BaseModel):
    lesson_id: UUID
    status: LessonProgressStatus
    started_at: datetime | None = Field(
        description="When the lesson was opened for the first time."
    )
    completed_at: datetime | None = Field(
        description="When the lesson was completed for the first time."
    )
    is_locked: bool = Field(
        description="Whether an earlier lesson of the course must be completed first."
    )

    @classmethod
    def from_progress(cls, progress: LessonProgress) -> Self:
        return cls(
            lesson_id=progress.lesson_id,
            status=progress.status,
            started_at=progress.started_at,
            completed_at=progress.completed_at,
            is_locked=progress.is_locked,
        )


class CourseProgressResponse(BaseModel):
    course_id: UUID
    lesson_count: int = Field(description="Number of published lessons.")
    completed_lesson_count: int
    next_lesson_id: UUID | None = Field(
        description=(
            "The lesson to continue with: the first one that is not completed. "
            "Null when there is none left."
        )
    )
    lessons: list[LessonProgressResponse] = Field(
        description="Every published lesson, in the order of the course."
    )

    @classmethod
    def from_progress(cls, progress: CourseProgress) -> Self:
        return cls(
            course_id=progress.course_id,
            lesson_count=len(progress.lessons),
            completed_lesson_count=progress.completed_lesson_count,
            next_lesson_id=progress.next_lesson_id,
            lessons=[
                LessonProgressResponse.from_progress(lesson)
                for lesson in progress.lessons
            ],
        )


class CourseProgressListResponse(BaseModel):
    items: list[CourseProgressResponse]


class LearningStreakResponse(BaseModel):
    day_count: int = Field(
        description=(
            "Days in a row on which the user started or completed a lesson, up to "
            "today or yesterday."
        )
    )
    includes_today: bool = Field(
        description="If false, the streak ends unless the user continues it today."
    )

    @classmethod
    def from_streak(cls, streak: LearningStreak) -> Self:
        return cls(day_count=streak.day_count, includes_today=streak.includes_today)


def _publication_time(value: datetime | None) -> datetime:
    if value is None:
        # The entities refuse to be published without a publication time.
        raise RuntimeError("Published content has no publication time.")
    return value
