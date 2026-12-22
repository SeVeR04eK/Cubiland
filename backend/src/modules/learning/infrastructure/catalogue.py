from collections import defaultdict
from datetime import datetime
from uuid import UUID

from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.learning.application.catalogue import (
    CoursePage,
    PublishedCourse,
    PublishedLesson,
    PublishedLessonSummary,
    PublishedSection,
)
from src.modules.learning.domain import (
    LessonContent,
    PublicationStatus,
    SkillLevel,
)
from src.modules.learning.infrastructure.models import (
    CourseModel,
    CourseSectionModel,
    LessonModel,
)

_COURSE_IS_PUBLISHED = CourseModel.status == PublicationStatus.PUBLISHED
_LESSON_IS_PUBLISHED = LessonModel.status == PublicationStatus.PUBLISHED

_LESSON_COUNT = (
    select(func.count(LessonModel.id))
    .join(CourseSectionModel, LessonModel.section_id == CourseSectionModel.id)
    .where(CourseSectionModel.course_id == CourseModel.id, _LESSON_IS_PUBLISHED)
    .correlate(CourseModel)
    .scalar_subquery()
)


class SqlAlchemyCourseCatalogue:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_courses(self, *, limit: int, offset: int) -> CoursePage:
        total = await self._session.scalar(
            select(func.count(CourseModel.id)).where(_COURSE_IS_PUBLISHED)
        )
        rows = await self._session.execute(
            select(CourseModel, _LESSON_COUNT)
            .where(_COURSE_IS_PUBLISHED)
            # Positions are not unique in the database, so the id keeps pages
            # stable if two courses ever share one.
            .order_by(CourseModel.position, CourseModel.id)
            .limit(limit)
            .offset(offset)
        )
        return CoursePage(
            items=tuple(_course(row[0], row[1]) for row in rows),
            total=total or 0,
        )

    async def get_course(self, course_id: UUID) -> PublishedCourse | None:
        row = (
            await self._session.execute(
                select(CourseModel, _LESSON_COUNT).where(
                    CourseModel.id == course_id, _COURSE_IS_PUBLISHED
                )
            )
        ).one_or_none()
        return _course(row[0], row[1]) if row is not None else None

    async def list_sections(self, course_id: UUID) -> list[PublishedSection]:
        rows = await self._session.execute(
            _visible_lessons(
                select(
                    CourseSectionModel,
                    LessonModel.id,
                    LessonModel.title,
                    LessonModel.position,
                )
            )
            .where(CourseSectionModel.course_id == course_id)
            .order_by(
                CourseSectionModel.position,
                CourseSectionModel.id,
                LessonModel.position,
                LessonModel.id,
            )
        )
        sections: dict[UUID, CourseSectionModel] = {}
        lessons: defaultdict[UUID, list[PublishedLessonSummary]] = defaultdict(list)
        for section, lesson_id, title, position in rows:
            sections[section.id] = section
            lessons[section.id].append(
                PublishedLessonSummary(lesson_id, title, position)
            )
        return [
            PublishedSection(
                id=section.id,
                course_id=section.course_id,
                title=section.title,
                description=section.description,
                position=section.position,
                lessons=tuple(lessons[section.id]),
            )
            for section in sections.values()
        ]

    async def list_section_lessons(
        self, section_id: UUID
    ) -> list[PublishedLessonSummary]:
        rows = await self._session.execute(
            _visible_lessons(
                select(LessonModel.id, LessonModel.title, LessonModel.position)
            )
            .where(CourseSectionModel.id == section_id)
            .order_by(LessonModel.position, LessonModel.id)
        )
        return [
            PublishedLessonSummary(lesson_id, title, position)
            for lesson_id, title, position in rows
        ]

    async def get_lesson(self, lesson_id: UUID) -> PublishedLesson | None:
        row = (
            await self._session.execute(
                _visible_lessons(
                    select(LessonModel, CourseSectionModel.course_id)
                ).where(LessonModel.id == lesson_id)
            )
        ).one_or_none()
        if row is None:
            return None
        lesson, course_id = row
        return PublishedLesson(
            id=lesson.id,
            course_id=course_id,
            section_id=lesson.section_id,
            title=lesson.title,
            position=lesson.position,
            content=LessonContent.model_validate(lesson.content),
            published_at=_publication_time(lesson.published_at),
        )


def _visible_lessons[*Ts](query: Select[*Ts]) -> Select[*Ts]:
    """Join lessons to their sections and courses and drop unpublished ones.

    Every lesson query goes through here, so the rule that a lesson also needs
    a published course cannot be forgotten in one of them.
    """
    return (
        query.select_from(LessonModel)
        .join(CourseSectionModel, LessonModel.section_id == CourseSectionModel.id)
        .join(CourseModel, CourseSectionModel.course_id == CourseModel.id)
        .where(_LESSON_IS_PUBLISHED, _COURSE_IS_PUBLISHED)
    )


def _course(model: CourseModel, lesson_count: int) -> PublishedCourse:
    return PublishedCourse(
        id=model.id,
        title=model.title,
        description=model.description,
        puzzle=model.puzzle,
        skill_level=SkillLevel(model.skill_level),
        position=model.position,
        lesson_count=lesson_count,
        published_at=_publication_time(model.published_at),
    )


def _publication_time(value: datetime | None) -> datetime:
    if value is None:
        # Ruled out by the published_at_set CHECK constraints.
        raise RuntimeError("Published content has no publication time.")
    return value
