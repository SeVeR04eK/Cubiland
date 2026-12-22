from collections.abc import Iterator
from datetime import UTC, datetime
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from src.core.rate_limiting import limiter
from src.main import api_app
from src.modules.learning.application.catalogue import (
    CoursePage,
    PublishedCourse,
    PublishedLesson,
    PublishedLessonSummary,
    PublishedSection,
)
from src.modules.learning.application.course_service import CourseService
from src.modules.learning.domain import LessonContent, SkillLevel
from src.modules.learning.presentation.dependencies import get_course_service

PUBLISHED_AT = datetime(2026, 1, 1, tzinfo=UTC)
COURSE_ID, SECTION_ID, LESSON_ID = uuid4(), uuid4(), uuid4()
SUMMARY = PublishedLessonSummary(LESSON_ID, "White cross", 1)
COURSE = PublishedCourse(
    id=COURSE_ID,
    title="Beginner 3×3×3",
    description="The layer-by-layer method.",
    puzzle="3×3×3",
    skill_level=SkillLevel.BEGINNER,
    position=1,
    lesson_count=1,
    published_at=PUBLISHED_AT,
)
CONTENT = {
    "version": 1,
    "objective": "Build a white cross.",
    "blocks": [{"type": "moves", "notation": "F2", "description": "Half turn."}],
}


class StubCatalogue:
    def __init__(self) -> None:
        self.requested_page: tuple[int, int] | None = None

    async def list_courses(self, *, limit: int, offset: int) -> CoursePage:
        self.requested_page = (limit, offset)
        return CoursePage(items=(COURSE,), total=1)

    async def get_course(self, course_id: UUID) -> PublishedCourse | None:
        return COURSE if course_id == COURSE_ID else None

    async def list_sections(self, course_id: UUID) -> list[PublishedSection]:
        return [
            PublishedSection(SECTION_ID, course_id, "First layer", None, 1, (SUMMARY,))
        ]

    async def list_section_lessons(
        self, section_id: UUID
    ) -> list[PublishedLessonSummary]:
        return [SUMMARY] if section_id == SECTION_ID else []

    async def get_lesson(self, lesson_id: UUID) -> PublishedLesson | None:
        if lesson_id != LESSON_ID:
            return None
        return PublishedLesson(
            id=LESSON_ID,
            course_id=COURSE_ID,
            section_id=SECTION_ID,
            title="White cross",
            position=1,
            content=LessonContent.model_validate(CONTENT),
            published_at=PUBLISHED_AT,
        )


@pytest.fixture
def catalogue() -> StubCatalogue:
    return StubCatalogue()


@pytest.fixture
def client(catalogue: StubCatalogue) -> Iterator[TestClient]:
    """A signed-out client: no request below sends credentials."""
    api_app.dependency_overrides[get_course_service] = lambda: CourseService(catalogue)
    limiter.reset()
    client = TestClient(api_app)
    try:
        yield client
    finally:
        client.close()
        limiter.reset()
        api_app.dependency_overrides.pop(get_course_service, None)


COURSE_JSON = {
    "id": str(COURSE_ID),
    "title": "Beginner 3×3×3",
    "description": "The layer-by-layer method.",
    "puzzle": "3×3×3",
    "skill_level": "BEGINNER",
    "position": 1,
    "lesson_count": 1,
    "published_at": "2026-01-01T00:00:00Z",
}
SUMMARY_JSON = {"id": str(LESSON_ID), "title": "White cross", "position": 1}


def test_course_list_is_paginated(client: TestClient, catalogue: StubCatalogue) -> None:
    response = client.get("/api/v1/courses")

    assert response.status_code == 200
    assert response.json() == {
        "items": [COURSE_JSON],
        "pagination": {"limit": 20, "offset": 0, "total": 1},
    }
    client.get("/api/v1/courses?limit=5&offset=10")
    assert catalogue.requested_page == (5, 10)


@pytest.mark.parametrize("query", ["limit=0", "limit=101", "offset=-1", "limit=x"])
def test_course_list_rejects_invalid_pagination(client: TestClient, query: str) -> None:
    response = client.get(f"/api/v1/courses?{query}")

    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == query.split("=")[0]


def test_course_is_returned(client: TestClient) -> None:
    response = client.get(f"/api/v1/courses/{COURSE_ID}")

    assert response.status_code == 200
    assert response.json() == COURSE_JSON


def test_sections_include_their_lessons(client: TestClient) -> None:
    response = client.get(f"/api/v1/courses/{COURSE_ID}/sections")

    assert response.status_code == 200
    assert response.json() == {
        "items": [
            {
                "id": str(SECTION_ID),
                "course_id": str(COURSE_ID),
                "title": "First layer",
                "description": None,
                "position": 1,
                "lessons": [SUMMARY_JSON],
            }
        ]
    }


def test_section_lessons_are_returned(client: TestClient) -> None:
    response = client.get(f"/api/v1/sections/{SECTION_ID}/lessons")

    assert response.status_code == 200
    assert response.json() == {"items": [SUMMARY_JSON]}


def test_lesson_is_returned_with_its_content(client: TestClient) -> None:
    response = client.get(f"/api/v1/lessons/{LESSON_ID}")

    assert response.status_code == 200
    assert response.json() == {
        **SUMMARY_JSON,
        "course_id": str(COURSE_ID),
        "section_id": str(SECTION_ID),
        "content": CONTENT,
        "published_at": "2026-01-01T00:00:00Z",
    }


@pytest.mark.parametrize(
    "path", ["courses/{}", "courses/{}/sections", "sections/{}/lessons", "lessons/{}"]
)
def test_unavailable_content_is_not_found(client: TestClient, path: str) -> None:
    response = client.get(f"/api/v1/{path.format(uuid4())}")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"
    assert client.get(f"/api/v1/{path.format('not-a-uuid')}").status_code == 422
