from collections.abc import Sequence
from dataclasses import asdict
from uuid import UUID

from pydantic import TypeAdapter
from sqlalchemy import Select, delete, func, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.learning.domain import (
    Course,
    CourseSection,
    CourseSource,
    Lesson,
    LessonContent,
    LessonProgressStatus,
    LessonSummary,
    PublicationStatus,
    SkillLevel,
    UserLessonProgress,
)
from src.modules.learning.infrastructure.models import (
    CourseModel,
    CourseSectionModel,
    LessonModel,
    UserLessonProgressModel,
)
from src.shared.domain import UserId

_COURSE_IS_PUBLISHED = CourseModel.status == PublicationStatus.PUBLISHED
_LESSON_IS_PUBLISHED = LessonModel.status == PublicationStatus.PUBLISHED
_LESSON_SECTION_ID = select(LessonModel.section_id)

# Rebuilds the domain's dataclasses from the JSONB column.
_LESSON_CONTENT = TypeAdapter(LessonContent)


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
        return [_course_from_model(model) for model in models]

    async def list_sections(self) -> list[CourseSection]:
        models = await self._session.scalars(select(CourseSectionModel))
        return [_section_from_model(model) for model in models]

    async def list_lessons(self) -> list[Lesson]:
        models = await self._session.scalars(select(LessonModel))
        return [_lesson_from_model(model) for model in models]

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
                    source=course.source.value,
                    needs_premium=course.needs_premium,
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
                    content=asdict(lesson.content),
                    status=lesson.status.value,
                    position=lesson.position,
                    created_at=lesson.created_at,
                    updated_at=lesson.updated_at,
                    published_at=lesson.published_at,
                )
            )
        await self._session.flush()

    async def delete(
        self,
        *,
        courses: Sequence[UUID] = (),
        sections: Sequence[UUID] = (),
        lessons: Sequence[UUID] = (),
    ) -> None:
        # From the inside out, as the foreign keys demand.
        for model, ids in (
            (LessonModel, lessons),
            (CourseSectionModel, sections),
            (CourseModel, courses),
        ):
            if ids:
                await self._session.execute(delete(model).where(model.id.in_(ids)))


class SqlAlchemyPublishedCourseRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_courses(self, *, limit: int, offset: int) -> list[Course]:
        models = await self._session.scalars(
            select(CourseModel)
            .where(_COURSE_IS_PUBLISHED)
            # Positions are not unique in the database, so the id keeps pages
            # stable if two courses ever share one.
            .order_by(CourseModel.position, CourseModel.id)
            .limit(limit)
            .offset(offset)
        )
        return [_course_from_model(model) for model in models]

    async def count_courses(self) -> int:
        count = await self._session.scalar(
            select(func.count(CourseModel.id)).where(_COURSE_IS_PUBLISHED)
        )
        return count or 0

    async def get_course(self, course_id: UUID) -> Course | None:
        model = await self._session.scalar(
            select(CourseModel).where(CourseModel.id == course_id, _COURSE_IS_PUBLISHED)
        )
        return _course_from_model(model) if model is not None else None

    async def count_lessons(self, course_id: UUID) -> int:
        count = await self._session.scalar(
            _visible_lessons(select(func.count(LessonModel.id))).where(
                CourseSectionModel.course_id == course_id
            )
        )
        return count or 0

    async def list_sections(self, course_ids: Sequence[UUID]) -> list[CourseSection]:
        models = await self._session.scalars(
            select(CourseSectionModel)
            .where(
                CourseSectionModel.course_id.in_(course_ids),
                CourseSectionModel.id.in_(_visible_lessons(_LESSON_SECTION_ID)),
            )
            .order_by(CourseSectionModel.position, CourseSectionModel.id)
        )
        return [_section_from_model(model) for model in models]

    async def get_section(self, section_id: UUID) -> CourseSection | None:
        model = await self._session.scalar(
            select(CourseSectionModel).where(
                CourseSectionModel.id == section_id,
                CourseSectionModel.id.in_(_visible_lessons(_LESSON_SECTION_ID)),
            )
        )
        return _section_from_model(model) if model is not None else None

    async def list_lessons(self, section_ids: Sequence[UUID]) -> list[LessonSummary]:
        # Only this much: the text is most of a lesson, and no list shows it.
        rows = await self._session.execute(
            _visible_lessons(
                select(
                    LessonModel.id,
                    LessonModel.section_id,
                    LessonModel.title,
                    LessonModel.position,
                    LessonModel.content["objective"].astext.label("objective"),
                )
            )
            .where(LessonModel.section_id.in_(section_ids))
            .order_by(LessonModel.position, LessonModel.id)
        )
        return [
            LessonSummary(
                id=row.id,
                section_id=row.section_id,
                title=row.title,
                position=row.position,
                objective=row.objective,
            )
            for row in rows
        ]

    async def list_lesson_ids(self, course_id: UUID) -> list[UUID]:
        lesson_ids = await self._session.scalars(
            _visible_lessons(select(LessonModel.id))
            .where(CourseSectionModel.course_id == course_id)
            .order_by(
                CourseSectionModel.position,
                CourseSectionModel.id,
                LessonModel.position,
                LessonModel.id,
            )
        )
        return list(lesson_ids)

    async def list_lesson_ids_by_course(self) -> dict[UUID, list[UUID]]:
        rows = await self._session.execute(
            _visible_lessons(
                select(CourseSectionModel.course_id, LessonModel.id)
            ).order_by(
                CourseModel.position,
                CourseModel.id,
                CourseSectionModel.position,
                CourseSectionModel.id,
                LessonModel.position,
                LessonModel.id,
            )
        )
        lesson_ids: dict[UUID, list[UUID]] = {}
        for course_id, lesson_id in rows:
            lesson_ids.setdefault(course_id, []).append(lesson_id)
        return lesson_ids

    async def get_lesson(self, lesson_id: UUID) -> Lesson | None:
        model = await self._session.scalar(
            _visible_lessons(select(LessonModel)).where(LessonModel.id == lesson_id)
        )
        return _lesson_from_model(model) if model is not None else None

    async def get_lesson_course_id(self, lesson_id: UUID) -> UUID | None:
        return await self._session.scalar(
            _visible_lessons(select(CourseSectionModel.course_id)).where(
                LessonModel.id == lesson_id
            )
        )


class SqlAlchemyUserLessonProgressRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_for_user(self, user_id: UserId) -> list[UserLessonProgress]:
        models = await self._session.scalars(
            select(UserLessonProgressModel).where(
                UserLessonProgressModel.user_id == user_id.value
            )
        )
        return [_progress_from_model(model) for model in models]

    async def list_for_lessons(
        self, user_id: UserId, lesson_ids: Sequence[UUID]
    ) -> list[UserLessonProgress]:
        models = await self._session.scalars(
            select(UserLessonProgressModel).where(
                UserLessonProgressModel.user_id == user_id.value,
                UserLessonProgressModel.lesson_id.in_(lesson_ids),
            )
        )
        return [_progress_from_model(model) for model in models]

    async def get_or_add_for_update(
        self, progress: UserLessonProgress
    ) -> UserLessonProgress:
        # Inserted before it is read, because a row that does not exist yet
        # cannot be locked. If the same request is sent twice at once, one
        # INSERT waits for the other and then does nothing, and the SELECT
        # returns the row that the other one stored.
        await self._session.execute(
            insert(UserLessonProgressModel)
            .values(
                id=progress.id,
                user_id=progress.user_id.value,
                lesson_id=progress.lesson_id,
                status=progress.status.value,
                completed_at=progress.completed_at,
                created_at=progress.created_at,
                updated_at=progress.updated_at,
            )
            .on_conflict_do_nothing(
                index_elements=[
                    UserLessonProgressModel.user_id,
                    UserLessonProgressModel.lesson_id,
                ]
            )
        )
        # populate_existing: without it a copy of the row read earlier in this
        # session would be returned instead of the state read under the lock.
        models = await self._session.scalars(
            select(UserLessonProgressModel)
            .where(
                UserLessonProgressModel.user_id == progress.user_id.value,
                UserLessonProgressModel.lesson_id == progress.lesson_id,
            )
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        return _progress_from_model(models.one())

    async def update(self, progress: UserLessonProgress) -> None:
        model = await self._session.get(UserLessonProgressModel, progress.id)
        if model is None:
            return
        model.status = progress.status.value
        model.completed_at = progress.completed_at
        model.updated_at = progress.updated_at
        await self._session.flush()


def _visible_lessons[*Ts](query: Select[*Ts]) -> Select[*Ts]:
    """Join lessons to their sections and courses and drop unpublished ones.

    Every lesson query for learners goes through here, so the rule that a
    lesson also needs a published course cannot be forgotten in one of them.
    """
    return (
        query.select_from(LessonModel)
        .join(CourseSectionModel, LessonModel.section_id == CourseSectionModel.id)
        .join(CourseModel, CourseSectionModel.course_id == CourseModel.id)
        .where(_LESSON_IS_PUBLISHED, _COURSE_IS_PUBLISHED)
    )


def _course_from_model(model: CourseModel) -> Course:
    return Course(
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
        source=CourseSource(model.source),
        needs_premium=model.needs_premium,
    )


def _section_from_model(model: CourseSectionModel) -> CourseSection:
    return CourseSection(
        id=model.id,
        course_id=model.course_id,
        title=model.title,
        description=model.description,
        position=model.position,
        created_at=model.created_at,
        updated_at=model.updated_at,
    )


def _lesson_from_model(model: LessonModel) -> Lesson:
    return Lesson(
        id=model.id,
        section_id=model.section_id,
        title=model.title,
        content=_LESSON_CONTENT.validate_python(model.content),
        status=PublicationStatus(model.status),
        position=model.position,
        created_at=model.created_at,
        updated_at=model.updated_at,
        published_at=model.published_at,
    )


def _progress_from_model(model: UserLessonProgressModel) -> UserLessonProgress:
    return UserLessonProgress(
        id=model.id,
        user_id=UserId(model.user_id),
        lesson_id=model.lesson_id,
        status=LessonProgressStatus(model.status),
        completed_at=model.completed_at,
        created_at=model.created_at,
        updated_at=model.updated_at,
    )
