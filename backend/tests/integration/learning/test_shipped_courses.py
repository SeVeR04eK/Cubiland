import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.paths import COURSE_CONTENT_ROOT
from src.modules.content_management.infrastructure.yaml_courses import load_courses
from src.modules.learning.domain import PublicationStatus
from src.modules.learning.infrastructure.repositories import (
    SqlAlchemyPublishedCourseRepository,
)
from tests.integration.learning.test_course_content import import_courses

type Sessions = async_sessionmaker[AsyncSession]


def test_learning_to_solve_the_cube_is_free() -> None:
    first, *others = sorted(
        load_courses(COURSE_CONTENT_ROOT), key=lambda course: course.position
    )

    assert first.title == "Beginner 3×3×3"
    assert not first.needs_premium
    assert {course.title for course in others if course.needs_premium} == {
        "Full CFOP",
        "Advanced F2L",
    }


@pytest.mark.anyio
async def test_shipped_content_can_be_imported_repeatedly(
    isolated_session_factory: Sessions,
) -> None:
    courses = load_courses(COURSE_CONTENT_ROOT)

    first = await import_courses(isolated_session_factory, *courses)
    second = await import_courses(isolated_session_factory, *courses)

    assert (second.created, second.updated, second.archived) == ([], [], [])
    assert second.unchanged == len(first.created)
    async with isolated_session_factory() as session:
        published_courses = SqlAlchemyPublishedCourseRepository(session)
        for authored in courses:
            for group in authored.sections:
                for item in group.lessons:
                    stored = await published_courses.get_lesson(item.id)
                    if item.status is PublicationStatus.PUBLISHED:
                        assert stored is not None
                        assert stored.content == item.content
                        assert stored.section_id == group.id
