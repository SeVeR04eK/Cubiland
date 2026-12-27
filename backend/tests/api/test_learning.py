from collections.abc import Iterator, Sequence
from datetime import UTC, datetime, tzinfo
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from src.core.rate_limiting import limiter
from src.main import api_app
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
)
from src.modules.learning.application.course_service import CourseService
from src.modules.learning.domain import (
    Course,
    CourseSection,
    LearningStreak,
    Lesson,
    LessonContent,
    LessonSummary,
    PublicationStatus,
    SkillLevel,
)
from src.modules.learning.domain.lesson_content import MovesBlock
from src.modules.learning.presentation.dependencies import (
    get_course_service,
    get_learning_progress_service,
)
from src.shared.domain import UserId

PUBLISHED_AT = datetime(2026, 1, 1, tzinfo=UTC)
COURSE_ID, SECTION_ID, LESSON_ID = uuid4(), uuid4(), uuid4()
CONTENT = {
    "version": 1,
    "objective": "Build a white cross.",
    "blocks": [{"type": "moves", "notation": "F2", "description": "Half turn."}],
}
COURSE = Course(
    id=COURSE_ID,
    title="Beginner 3×3×3",
    description="The layer-by-layer method.",
    puzzle="3×3×3",
    skill_level=SkillLevel.BEGINNER,
    status=PublicationStatus.PUBLISHED,
    position=1,
    created_at=PUBLISHED_AT,
    updated_at=PUBLISHED_AT,
    published_at=PUBLISHED_AT,
)
SECTION = CourseSection(
    id=SECTION_ID,
    course_id=COURSE_ID,
    title="First layer",
    description=None,
    position=1,
    created_at=PUBLISHED_AT,
    updated_at=PUBLISHED_AT,
)
LESSON = Lesson(
    id=LESSON_ID,
    section_id=SECTION_ID,
    title="White cross",
    content=LessonContent(
        version=1,
        objective="Build a white cross.",
        blocks=(MovesBlock(notation="F2", description="Half turn."),),
    ),
    status=PublicationStatus.PUBLISHED,
    position=1,
    created_at=PUBLISHED_AT,
    updated_at=PUBLISHED_AT,
    published_at=PUBLISHED_AT,
)


class InMemoryPublishedCourses:
    def __init__(self) -> None:
        self.requested_page: tuple[int, int] | None = None

    async def list_courses(self, *, limit: int, offset: int) -> list[Course]:
        self.requested_page = (limit, offset)
        return [COURSE]

    async def count_courses(self) -> int:
        return 1

    async def get_course(self, course_id: UUID) -> Course | None:
        return COURSE if course_id == COURSE_ID else None

    async def count_lessons(self, course_id: UUID) -> int:
        return 1 if course_id == COURSE_ID else 0

    async def list_sections(self, course_ids: Sequence[UUID]) -> list[CourseSection]:
        return [SECTION] if COURSE_ID in course_ids else []

    async def get_section(self, section_id: UUID) -> CourseSection | None:
        return SECTION if section_id == SECTION_ID else None

    async def list_lessons(self, section_ids: Sequence[UUID]) -> list[LessonSummary]:
        summary = LessonSummary(
            LESSON_ID,
            SECTION_ID,
            LESSON.title,
            LESSON.position,
            LESSON.content.objective,
        )
        return [summary] if SECTION_ID in section_ids else []

    async def get_lesson(self, lesson_id: UUID) -> Lesson | None:
        return LESSON if lesson_id == LESSON_ID else None


@pytest.fixture
def courses() -> InMemoryPublishedCourses:
    return InMemoryPublishedCourses()


@pytest.fixture
def client(courses: InMemoryPublishedCourses) -> Iterator[TestClient]:
    """A signed-out client: no request below sends credentials."""
    api_app.dependency_overrides[get_course_service] = lambda: CourseService(courses)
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
    "needs_premium": False,
}
SUMMARY_JSON = {
    "id": str(LESSON_ID),
    "title": "White cross",
    "position": 1,
    "objective": "Build a white cross.",
}
SECTION_JSON = {
    "id": str(SECTION_ID),
    "course_id": str(COURSE_ID),
    "title": "First layer",
    "description": None,
    "position": 1,
    "lessons": [SUMMARY_JSON],
}


def test_course_list_is_paginated(
    client: TestClient, courses: InMemoryPublishedCourses
) -> None:
    response = client.get("/api/v1/courses")

    assert response.status_code == 200
    assert response.json() == {
        "items": [{**COURSE_JSON, "sections": [SECTION_JSON]}],
        "pagination": {"limit": 20, "offset": 0, "total": 1},
    }
    client.get("/api/v1/courses?limit=5&offset=10")
    assert courses.requested_page == (5, 10)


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
    assert response.json() == {"items": [SECTION_JSON]}


def test_section_lessons_are_returned(client: TestClient) -> None:
    response = client.get(f"/api/v1/sections/{SECTION_ID}/lessons")

    assert response.status_code == 200
    assert response.json() == {"items": [SUMMARY_JSON]}


def test_lesson_is_returned_with_its_content(client: TestClient) -> None:
    response = client.get(f"/api/v1/lessons/{LESSON_ID}")

    assert response.status_code == 200
    assert response.json() == {
        "id": str(LESSON_ID),
        "title": "White cross",
        "position": 1,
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


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "courses/{}/progress"),
        ("GET", "lessons/{}/progress"),
        ("PUT", "lessons/{}/progress"),
        ("POST", "lessons/{}/complete"),
        ("GET", "learning/progress"),
        ("GET", "learning/streak?time_zone=UTC"),
    ],
)
def test_progress_needs_a_signed_in_user(
    client: TestClient, method: str, path: str
) -> None:
    response = client.request(method, f"/api/v1/{path.format(LESSON_ID)}")

    assert response.status_code == 401


class StreakService:
    """Answers with a streak and remembers the time zone it was asked for."""

    time_zone: tzinfo | None = None

    async def get_streak(self, user_id: UserId, time_zone: tzinfo) -> LearningStreak:
        self.time_zone = time_zone
        return LearningStreak(2, includes_today=False)


@pytest.fixture
def streaks(client: TestClient) -> Iterator[StreakService]:
    """Signs the client in."""
    service = StreakService()
    overrides = api_app.dependency_overrides
    overrides[get_learning_progress_service] = lambda: service
    overrides[get_current_user] = lambda: AuthenticatedUser(
        id=UserId.new(), roles=(Role.USER,), session_id=uuid4()
    )
    try:
        yield service
    finally:
        overrides.pop(get_learning_progress_service, None)
        overrides.pop(get_current_user, None)


# Chrome reports the last two, although both were renamed.
@pytest.mark.parametrize(
    "name", ["UTC", "Europe/London", "Europe/Kiev", "Asia/Calcutta"]
)
def test_streak_uses_the_time_zone_of_the_client(
    client: TestClient, streaks: StreakService, name: str
) -> None:
    response = client.get("/api/v1/learning/streak", params={"time_zone": name})

    assert response.status_code == 200
    assert response.json() == {"day_count": 2, "includes_today": False}
    assert str(streaks.time_zone) == name


@pytest.mark.parametrize(
    "query",
    [
        "",
        "?time_zone=",
        "?time_zone=Europe",
        "?time_zone=../../etc/passwd",
        f"?time_zone={'a' * 300}",
    ],
)
def test_streak_rejects_an_unknown_time_zone(
    client: TestClient, streaks: StreakService, query: str
) -> None:
    response = client.get(f"/api/v1/learning/streak{query}")

    assert response.status_code == 422
    assert streaks.time_zone is None
