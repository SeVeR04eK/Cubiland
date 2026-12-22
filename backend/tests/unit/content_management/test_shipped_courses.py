"""Checks of the content files that ship with the backend."""

import pytest

from src.core.paths import COURSE_CONTENT_ROOT, REPOSITORY_ROOT
from src.modules.content_management.application.course_content import (
    AuthoredCourse,
    find_problems,
)
from src.modules.content_management.infrastructure.yaml_courses import load_courses
from src.modules.learning.domain.lesson_content import ImageBlock

FRONTEND_PUBLIC = REPOSITORY_ROOT / "frontend" / "public"


@pytest.fixture(scope="module")
def shipped_courses() -> list[AuthoredCourse]:
    return load_courses(COURSE_CONTENT_ROOT)


def test_shipped_content_is_valid(shipped_courses: list[AuthoredCourse]) -> None:
    assert find_problems(shipped_courses) == []


@pytest.mark.skipif(
    not FRONTEND_PUBLIC.is_dir(),
    reason="the frontend is not part of the backend image",
)
def test_shipped_lesson_images_exist_in_the_frontend(
    shipped_courses: list[AuthoredCourse],
) -> None:
    missing = [
        block.src
        for course in shipped_courses
        for section in course.sections
        for lesson in section.lessons
        for block in lesson.content.blocks
        if isinstance(block, ImageBlock)
        and not (FRONTEND_PUBLIC / block.src.removeprefix("/")).is_file()
    ]

    assert missing == []
