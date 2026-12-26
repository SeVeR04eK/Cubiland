"""Import and published_courses against PostgreSQL."""

import asyncio
from collections.abc import Sequence
from dataclasses import replace

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.composition.content_management import build_course_import_service
from src.modules.content_management.application.course_content import AuthoredCourse
from src.modules.content_management.application.import_service import ImportReport
from src.modules.identity.infrastructure.runtime import SystemClock
from src.modules.learning.application.course_service import CourseService
from src.modules.learning.application.exceptions import ContentNotAvailableError
from src.modules.learning.domain import PublicationStatus
from src.modules.learning.infrastructure.models import LessonModel
from src.modules.learning.infrastructure.repositories import (
    SqlAlchemyPublishedCourseRepository,
)
from src.modules.learning.presentation.dependencies import get_course_service
from tests.unit.content_management.builders import course, lesson, section

type Sessions = async_sessionmaker[AsyncSession]


async def import_courses(sessions: Sessions, *courses: AuthoredCourse) -> ImportReport:
    async with sessions() as session:
        return await build_course_import_service(session, SystemClock()).import_courses(
            courses
        )


async def _visible_titles(
    sessions: Sessions, item: AuthoredCourse
) -> Sequence[tuple[str, list[str]]]:
    async with sessions() as session:
        outlines = await CourseService(
            SqlAlchemyPublishedCourseRepository(session)
        ).list_sections(item.id)
    return [(o.section.title, [entry.title for entry in o.lessons]) for o in outlines]


@pytest.mark.anyio
async def test_removed_lesson_is_hidden_but_kept(
    isolated_session_factory: Sessions,
) -> None:
    kept, removed = lesson("Notation"), lesson("White cross")
    first, last = section(kept, title="Basics"), section(removed, title="First layer")
    authored = course(first, last)
    await import_courses(isolated_session_factory, authored)
    assert await _visible_titles(isolated_session_factory, authored) == [
        ("Basics", ["Notation"]),
        ("First layer", ["White cross"]),
    ]

    await import_courses(isolated_session_factory, replace(authored, sections=(first,)))

    assert await _visible_titles(isolated_session_factory, authored) == [
        ("Basics", ["Notation"])
    ]
    async with isolated_session_factory() as session:
        published_courses = SqlAlchemyPublishedCourseRepository(session)
        assert await published_courses.get_lesson(removed.id) is None
        assert await published_courses.get_section(last.id) is None
        assert await published_courses.count_lessons(authored.id) == 1
        stored = await session.get(LessonModel, removed.id)
    assert stored is not None and stored.status == "ARCHIVED"


@pytest.mark.anyio
async def test_only_published_lessons_of_published_courses_are_visible(
    isolated_session_factory: Sessions,
) -> None:
    draft = lesson("Draft", status=PublicationStatus.DRAFT)
    public = lesson("Public")
    published = course(section(draft, public), position=2)
    hidden_lesson = lesson("Hidden", status=PublicationStatus.DRAFT)
    hidden_section = section(hidden_lesson)
    hidden = course(hidden_section, status=PublicationStatus.DRAFT, position=1)
    await import_courses(isolated_session_factory, published, hidden)
    async with isolated_session_factory() as session, session.begin():
        # The files cannot express this, but the database can hold it: the
        # lesson's own status must not be enough to make it public.
        model = await session.get_one(LessonModel, hidden_lesson.id)
        model.published_at = model.created_at
        model.status = "PUBLISHED"

    async with isolated_session_factory() as session:
        published_courses = SqlAlchemyPublishedCourseRepository(session)
        page = await published_courses.list_courses(limit=20, offset=0)
        assert [item.id for item in page] == [published.id]
        assert await published_courses.list_courses(limit=20, offset=1) == []
        assert await published_courses.count_courses() == 1
        assert await published_courses.count_lessons(published.id) == 1
        assert await published_courses.count_lessons(hidden.id) == 0
        assert await published_courses.list_sections([hidden.id]) == []
        assert await published_courses.list_lesson_ids_by_course() == {
            published.id: [public.id]
        }
        assert await published_courses.list_lessons([hidden_section.id]) == []
        assert await published_courses.get_course(hidden.id) is None
        assert await published_courses.get_lesson(hidden_lesson.id) is None
        assert await published_courses.get_section(hidden_section.id) is None
        assert await published_courses.get_lesson(draft.id) is None
        assert await published_courses.get_lesson(public.id) is not None


@pytest.mark.anyio
async def test_the_list_has_the_lessons_of_every_course_in_order(
    isolated_session_factory: Sessions,
) -> None:
    second = course(
        section(lesson("Pairs"), lesson("Slots"), title="F2L"),
        section(lesson("Edges"), title="OLL"),
        title="CFOP",
        position=2,
    )
    first = course(section(lesson("Notation"), title="Basics"), position=1)
    empty = course(title="Empty", position=3)
    await import_courses(isolated_session_factory, second, first, empty)

    async with isolated_session_factory() as session:
        page = await (await get_course_service(session)).list_courses(
            limit=20, offset=0
        )
        assert [
            [
                (group.section.title, [item.title for item in group.lessons])
                for group in outline.sections
            ]
            for outline in page.items
        ] == [
            [("Basics", ["Notation"])],
            [("F2L", ["Pairs", "Slots"]), ("OLL", ["Edges"])],
            [],
        ]
        assert [outline.lesson_count for outline in page.items] == [1, 3, 0]


@pytest.mark.anyio
async def test_one_request_reads_one_state_of_the_content(
    isolated_session_factory: Sessions,
) -> None:
    group = section(lesson())
    authored = course(group)
    other = course(title="Other", position=2)
    await import_courses(isolated_session_factory, authored, other)

    async with isolated_session_factory() as session:
        service = await get_course_service(session)
        assert (await service.get_course(authored.id)).lesson_count == 1
        await import_courses(isolated_session_factory, other)
        assert len(await service.list_sections(authored.id)) == 1

    async with isolated_session_factory() as session:
        with pytest.raises(ContentNotAvailableError):
            await (await get_course_service(session)).list_sections(authored.id)


@pytest.mark.anyio
async def test_concurrent_first_imports_do_not_collide(
    isolated_session_factory: Sessions,
) -> None:
    authored = course(section(lesson()))

    reports = await asyncio.gather(
        *(import_courses(isolated_session_factory, authored) for _ in range(3))
    )

    assert sorted(len(report.created) for report in reports) == [0, 0, 3]
    async with isolated_session_factory() as session:
        assert await session.scalar(select(func.count(LessonModel.id))) == 1
