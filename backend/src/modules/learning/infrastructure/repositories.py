from collections.abc import Sequence

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.learning.domain import (
    Course,
    CourseSection,
    Lesson,
    LessonContent,
    PublicationStatus,
    SkillLevel,
)
from src.modules.learning.infrastructure.models import (
    CourseModel,
    CourseSectionModel,
    LessonModel,
)


class SqlAlchemyCourseContentRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def lock(self) -> None:
        # Writers read everything, compare, then write. Two of them at once
        # would both insert the same new rows, and a row lock cannot cover rows
        # that do not exist yet. This mode excludes itself and other writes but
        # not plain reads, so learners are not blocked.
        await self._session.execute(
            text("LOCK TABLE learning_courses IN SHARE ROW EXCLUSIVE MODE")
        )

    async def list_courses(self) -> list[Course]:
        models = await self._session.scalars(select(CourseModel))
        return [
            Course(
                id=model.id,
                title=model.title,
                description=model.description,
                puzzle=model.puzzle,
                skill_level=SkillLevel(model.skill_level),
                status=PublicationStatus(model.status),
                position=model.position,
                created_at=model.created_at,
                updated_at=model.updated_at,
                published_at=model.published_at,
            )
            for model in models
        ]

    async def list_sections(self) -> list[CourseSection]:
        models = await self._session.scalars(select(CourseSectionModel))
        return [
            CourseSection(
                id=model.id,
                course_id=model.course_id,
                title=model.title,
                description=model.description,
                position=model.position,
                created_at=model.created_at,
                updated_at=model.updated_at,
            )
            for model in models
        ]

    async def list_lessons(self) -> list[Lesson]:
        models = await self._session.scalars(select(LessonModel))
        return [
            Lesson(
                id=model.id,
                section_id=model.section_id,
                title=model.title,
                content=LessonContent.model_validate(model.content),
                status=PublicationStatus(model.status),
                position=model.position,
                created_at=model.created_at,
                updated_at=model.updated_at,
                published_at=model.published_at,
            )
            for model in models
        ]

    async def save_courses(self, courses: Sequence[Course]) -> None:
        for course in courses:
            await self._session.merge(
                CourseModel(
                    id=course.id,
                    title=course.title,
                    description=course.description,
                    puzzle=course.puzzle,
                    skill_level=course.skill_level.value,
                    status=course.status.value,
                    position=course.position,
                    created_at=course.created_at,
                    updated_at=course.updated_at,
                    published_at=course.published_at,
                )
            )
        # The models declare no ORM relationships, so SQLAlchemy does not know
        # that sections must be inserted after their courses. Flushing here,
        # and after the sections, keeps the foreign keys satisfied.
        await self._session.flush()

    async def save_sections(self, sections: Sequence[CourseSection]) -> None:
        for section in sections:
            await self._session.merge(
                CourseSectionModel(
                    id=section.id,
                    course_id=section.course_id,
                    title=section.title,
                    description=section.description,
                    position=section.position,
                    created_at=section.created_at,
                    updated_at=section.updated_at,
                )
            )
        await self._session.flush()

    async def save_lessons(self, lessons: Sequence[Lesson]) -> None:
        for lesson in lessons:
            await self._session.merge(
                LessonModel(
                    id=lesson.id,
                    section_id=lesson.section_id,
                    title=lesson.title,
                    content=lesson.content.model_dump(mode="json"),
                    status=lesson.status.value,
                    position=lesson.position,
                    created_at=lesson.created_at,
                    updated_at=lesson.updated_at,
                    published_at=lesson.published_at,
                )
            )
        await self._session.flush()
