"""The admin panel's routes against PostgreSQL, and what learners see of them."""

from collections.abc import AsyncIterator
from datetime import UTC, date, datetime
from typing import Any
from uuid import UUID, uuid4

import httpx2
import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.rate_limiting import limiter
from src.infrastructure.database.session import get_session
from src.main import api_app
from src.modules.analytics.domain import CountKind, DailyCount
from src.modules.analytics.infrastructure.unit_of_work import (
    SqlAlchemyAnalyticsUnitOfWork,
)
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
)
from src.shared.domain import UserId
from tests.integration.learning.test_course_content import import_courses
from tests.unit.content_management.builders import course, lesson, section

type Sessions = async_sessionmaker[AsyncSession]

pytestmark = pytest.mark.anyio

DETAILS = {
    "title": "Blindfolded",
    "description": "Solve the cube without looking.",
    "puzzle": "3×3×3",
    "skill_level": "ADVANCED",
    "needs_premium": True,
}
LESSON = {
    "title": "Letters",
    "content": {
        "version": 1,
        "objective": "Name every sticker.",
        "blocks": [
            {"type": "paragraph", "text": "Every sticker has a letter."},
            {"type": "moves", "notation": "R U R'", "description": "Try it."},
        ],
    },
}


@pytest.fixture
async def api(
    isolated_session_factory: Sessions,
) -> AsyncIterator[httpx2.AsyncClient]:
    async def session() -> AsyncIterator[AsyncSession]:
        async with isolated_session_factory() as opened:
            yield opened

    api_app.dependency_overrides[get_session] = session
    api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id=UserId.new(), roles=(Role.USER, Role.ADMIN), session_id=uuid4()
    )
    limiter.reset()
    try:
        async with httpx2.AsyncClient(
            transport=httpx2.ASGITransport(app=api_app),
            base_url="http://test/api/v1",
        ) as client:
            yield client
    finally:
        limiter.reset()
        api_app.dependency_overrides.clear()


async def _json(response: httpx2.Response, status: int = 200) -> Any:
    assert response.status_code == status, response.text
    return response.json()


async def test_course_is_written_published_and_withdrawn(
    api: httpx2.AsyncClient,
) -> None:
    created = await _json(await api.post("/admin/courses", json=DETAILS), 201)
    path = f"/admin/courses/{created['id']}"
    assert (created["status"], created["source"]) == ("DRAFT", "PANEL")
    outline = await _json(
        await api.post(f"{path}/sections", json={"title": "Memo"}), 201
    )
    section_id = outline["sections"][0]["id"]
    written = await _json(
        await api.post(f"/admin/sections/{section_id}/lessons", json=LESSON), 201
    )
    assert written["content"] == LESSON["content"]
    # Nothing of it is public yet.
    assert (await _json(await api.get("/courses")))["items"] == []

    assert (await api.post(f"{path}/publish", json={})).status_code == 409
    published = await _json(
        await api.post(f"{path}/publish", json={"with_lessons": True})
    )
    assert (published["lesson_count"], published["published_lesson_count"]) == (1, 1)
    assert not published["is_deletable"]
    public = (await _json(await api.get("/courses")))["items"]
    lessons = public[0]["sections"][0]["lessons"]
    assert [item["title"] for item in lessons] == ["Letters"]

    newest = published["sections"][0]["lessons"][0]["updated_at"]
    changed = await _json(
        await api.put(
            f"/admin/lessons/{written['id']}",
            json=LESSON | {"title": "The letters", "based_on": newest},
        )
    )
    assert (changed["title"], changed["status"]) == ("The letters", "PUBLISHED")
    stale = LESSON | {"based_on": written["updated_at"]}
    response = await api.put(f"/admin/lessons/{written['id']}", json=stale)
    assert response.status_code == 409

    assert (await api.delete(path)).status_code == 409
    await _json(await api.post(f"{path}/archive"))
    assert (await _json(await api.get("/courses")))["items"] == []


async def test_draft_is_deleted_with_everything_in_it(api: httpx2.AsyncClient) -> None:
    created = await _json(await api.post("/admin/courses", json=DETAILS), 201)
    path = f"/admin/courses/{created['id']}"
    for title in ("Memo", "Execution"):
        outline = await _json(
            await api.post(f"{path}/sections", json={"title": title}), 201
        )
    first, second = (item["id"] for item in outline["sections"])
    for _ in range(2):
        await _json(
            await api.post(f"/admin/sections/{first}/lessons", json=LESSON), 201
        )
    outline = await _json(await api.delete(f"/admin/sections/{second}"))
    lessons = [item["id"] for item in outline["sections"][0]["lessons"]]
    outline = await _json(
        await api.put(
            f"/admin/sections/{first}/lessons/order", json={"ids": lessons[::-1]}
        )
    )
    assert [item["id"] for item in outline["sections"][0]["lessons"]] == lessons[::-1]
    outline = await _json(await api.delete(f"/admin/lessons/{lessons[0]}"))
    assert outline["lesson_count"] == 1

    assert (await api.delete(path)).status_code == 204
    assert (await api.get(path)).status_code == 404
    assert (await _json(await api.get("/admin/courses")))["items"] == []


async def test_import_leaves_a_changed_course_alone(
    api: httpx2.AsyncClient, isolated_session_factory: Sessions
) -> None:
    authored = course(section(lesson("Notation")))
    await import_courses(isolated_session_factory, authored)
    path = f"/admin/courses/{authored.id}"
    assert (await _json(await api.get(path)))["source"] == "FILES"
    await _json(await api.put(path, json=DETAILS))

    await import_courses(isolated_session_factory, authored)

    stored = await _json(await api.get(path))
    assert (stored["title"], stored["source"]) == ("Blindfolded", "PANEL")


async def test_visits_of_the_last_days(
    api: httpx2.AsyncClient, isolated_session_factory: Sessions
) -> None:
    today = datetime.now(UTC).date()
    async with isolated_session_factory() as session:
        async with SqlAlchemyAnalyticsUnitOfWork(session).transaction() as work:
            await work.counts.raise_to(
                [
                    DailyCount(day=today, kind=CountKind.VISITORS, count=3),
                    DailyCount(day=today, kind=CountKind.PAGE, name="/timer", count=5),
                    DailyCount(
                        day=today, kind=CountKind.REFERRER, name="example.org", count=2
                    ),
                    DailyCount(
                        day=date(2026, 1, 1),
                        kind=CountKind.PAGE,
                        name="/timer",
                        count=90,
                    ),
                ]
            )

    report = await _json(await api.get("/admin/visits", params={"days": 7}))

    assert len(report["days"]) == 7
    assert report["days"][0] == {"day": str(today), "visitors": 3, "views": 5}
    assert report["pages"] == [{"name": "/timer", "count": 5}]
    assert report["referrers"] == [{"name": "example.org", "count": 2}]


async def test_unknown_content_is_not_found(api: httpx2.AsyncClient) -> None:
    unknown: UUID = uuid4()

    assert (await api.get(f"/admin/courses/{unknown}")).status_code == 404
    assert (await api.get(f"/admin/lessons/{unknown}")).status_code == 404
    assert (await api.post(f"/admin/lessons/{unknown}/publish")).status_code == 404
