from datetime import datetime
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

from src.modules.content_management.application.course_editor import (
    CourseDetails,
    LessonDetails,
    ManagedCourse,
    ManagedLesson,
    ManagedSection,
    SectionDetails,
)
from src.modules.learning.domain import (
    MAX_DESCRIPTION_LENGTH,
    MAX_PUZZLE_LENGTH,
    MAX_TITLE_LENGTH,
    CourseSource,
    Lesson,
    LessonContent,
    PublicationStatus,
    SkillLevel,
)
from src.modules.learning.domain.lesson_content import ContentBlock

# PostgreSQL cannot store NUL characters.
_NO_NUL = r"^[^\x00]*$"

type Title = Annotated[
    str, StringConstraints(min_length=1, max_length=MAX_TITLE_LENGTH, pattern=_NO_NUL)
]
type Description = Annotated[
    str,
    StringConstraints(min_length=1, max_length=MAX_DESCRIPTION_LENGTH, pattern=_NO_NUL),
]
type Puzzle = Annotated[
    str, StringConstraints(min_length=1, max_length=MAX_PUZZLE_LENGTH, pattern=_NO_NUL)
]


class _Request(BaseModel):
    # Pydantic applies this to the domain's content blocks in a lesson, too.
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class CourseRequest(_Request):
    title: Title
    description: Description
    puzzle: Puzzle = Field(examples=["3×3×3"])
    skill_level: SkillLevel
    needs_premium: bool = Field(
        description="Whether only users with Premium can open its lessons."
    )

    def to_details(self) -> CourseDetails:
        return CourseDetails(
            title=self.title,
            description=self.description,
            puzzle=self.puzzle,
            skill_level=self.skill_level,
            needs_premium=self.needs_premium,
        )


class PublishCourseRequest(_Request):
    with_lessons: bool = Field(
        default=False, description="Whether to publish the drafts in it as well."
    )


class SectionRequest(_Request):
    title: Title
    description: Description | None = None

    def to_details(self) -> SectionDetails:
        return SectionDetails(title=self.title, description=self.description)


class OrderRequest(_Request):
    ids: list[UUID] = Field(description="Every id, in the new order.")


class LessonContentBody(_Request):
    """The content as it is stored, because that is what an author edits.

    The blocks check their own rules, as they do for the content files.
    """

    model_config = ConfigDict(from_attributes=True)

    version: Literal[1]
    objective: str = Field(description="What the learner can do after the lesson.")
    blocks: tuple[Annotated[ContentBlock, Field(discriminator="type")], ...]

    @model_validator(mode="after")
    def _check_rules(self) -> Self:
        self.to_content()
        return self

    def to_content(self) -> LessonContent:
        return LessonContent(
            version=self.version, objective=self.objective, blocks=self.blocks
        )


class LessonRequest(_Request):
    title: Title
    content: LessonContentBody

    def to_details(self) -> LessonDetails:
        return LessonDetails(title=self.title, content=self.content.to_content())


class ChangeLessonRequest(LessonRequest):
    based_on: datetime = Field(
        description="The `updated_at` of the lesson that the author has changed."
    )


class AdminCourseResponse(BaseModel):
    id: UUID
    title: str
    description: str
    puzzle: str
    skill_level: SkillLevel
    needs_premium: bool
    status: PublicationStatus
    source: CourseSource = Field(
        description=(
            "`FILES` as long as the import writes the course, and `PANEL` once an "
            "administrator has changed it."
        )
    )
    lesson_count: int = Field(description="Without archived lessons.")
    published_lesson_count: int
    is_deletable: bool = Field(
        description="Whether it was never published, with all that is in it."
    )
    updated_at: datetime

    @classmethod
    def from_course(cls, managed: ManagedCourse) -> Self:
        course = managed.course
        return cls(
            id=course.id,
            title=course.title,
            description=course.description,
            puzzle=course.puzzle,
            skill_level=course.skill_level,
            needs_premium=course.needs_premium,
            status=course.status,
            source=course.source,
            lesson_count=sum(
                lesson.status is not PublicationStatus.ARCHIVED
                for lesson in managed.lessons
            ),
            published_lesson_count=len(managed.published_lessons),
            is_deletable=course.published_at is None
            and all(lesson.published_at is None for lesson in managed.lessons),
            updated_at=course.updated_at,
        )


class AdminCourseListResponse(BaseModel):
    items: list[AdminCourseResponse]


class AdminLessonSummaryResponse(BaseModel):
    id: UUID
    title: str
    status: PublicationStatus
    is_deletable: bool = Field(description="Whether it was never published.")
    updated_at: datetime

    @classmethod
    def from_lesson(cls, lesson: Lesson) -> Self:
        return cls(
            id=lesson.id,
            title=lesson.title,
            status=lesson.status,
            is_deletable=lesson.published_at is None,
            updated_at=lesson.updated_at,
        )


class AdminSectionResponse(BaseModel):
    id: UUID
    title: str
    description: str | None
    lessons: list[AdminLessonSummaryResponse]

    @classmethod
    def from_section(cls, managed: ManagedSection) -> Self:
        return cls(
            id=managed.section.id,
            title=managed.section.title,
            description=managed.section.description,
            lessons=[
                AdminLessonSummaryResponse.from_lesson(lesson)
                for lesson in managed.lessons
            ],
        )


class AdminCourseOutlineResponse(AdminCourseResponse):
    sections: list[AdminSectionResponse]

    @classmethod
    def from_course(cls, managed: ManagedCourse) -> Self:
        course = AdminCourseResponse.from_course(managed)
        return cls(
            **course.model_dump(),
            sections=[
                AdminSectionResponse.from_section(item) for item in managed.sections
            ],
        )


class AdminLessonResponse(AdminLessonSummaryResponse):
    course_id: UUID
    section_id: UUID
    content: LessonContentBody

    @classmethod
    def from_managed(cls, managed: ManagedLesson) -> Self:
        lesson = managed.lesson
        summary = AdminLessonSummaryResponse.from_lesson(lesson)
        return cls(
            **summary.model_dump(),
            course_id=managed.course.id,
            section_id=lesson.section_id,
            content=LessonContentBody.model_validate(lesson.content),
        )
