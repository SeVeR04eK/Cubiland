"""The progress endpoints against PostgreSQL."""

import asyncio
from collections.abc import AsyncIterator, Coroutine, Sequence
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import httpx2
import pytest
from sqlalchemy import delete, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.rate_limiting import limiter
from src.infrastructure.database.session import get_session
from src.main import api_app
from src.modules.content_management.application.course_content import (
    AuthoredCourse,
    AuthoredLesson,
)
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.models import UserModel
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
)
from src.modules.learning.domain import PublicationStatus
from src.modules.learning.infrastructure.models import UserLessonProgressModel
from src.shared.domain import UserId
from tests.integration.database.test_database import isolated_database
from tests.integration.learning.test_course_content import import_courses
from tests.unit.content_management.builders import course, lesson, section

type Sessions = async_sessionmaker[AsyncSession]

pytestmark = pytest.mark.anyio

NOW = datetime(2026, 12, 23, 12, tzinfo=UTC)
NOTATION, CROSS, CORNERS = lesson("Notation"), lesson("Cross"), lesson("Corners")
COURSE = course(section(NOTATION, CROSS), section(CORNERS))


@pytest.fixture(scope="module")
async def isolated_session_factory() -> AsyncIterator[Sessions]:
    # Shared by the module, because creating all tables takes seconds. Every test
    # creates its own users, and a test that changes content adds its own course.
    async with isolated_database() as engine:
        sessions = async_sessionmaker(engine, expire_on_commit=False)
        await import_courses(sessions, COURSE)
        yield sessions


class Api(httpx2.AsyncClient):
    """Client whose requests are authenticated as ``user``."""

    user: UserId
    other_user: UserId

    async def course(self, item: AuthoredCourse = COURSE) -> dict[str, Any]:
        return _json(await self.get(f"courses/{item.id}/progress"))

    async def lesson(self, item: AuthoredLesson) -> dict[str, Any]:
        return _json(await self.get(f"lessons/{item.id}/progress"))

    async def open(self, item: AuthoredLesson) -> dict[str, Any]:
        return _json(await self.put(f"lessons/{item.id}/progress"))

    async def complete(self, item: AuthoredLesson) -> dict[str, Any]:
        return _json(await self.post(f"lessons/{item.id}/complete"))


def _json(response: httpx2.Response) -> dict[str, Any]:
    assert response.status_code == 200, response.text
    return response.json()


@pytest.fixture
async def api(isolated_session_factory: Sessions) -> AsyncIterator[Api]:
    async def session() -> AsyncIterator[AsyncSession]:
        async with isolated_session_factory() as opened:
            # As in production, authentication has already read through the
            # session, and ended the transaction of its reads.
            await opened.execute(select(1))
            await opened.rollback()
            yield opened

    transport = httpx2.ASGITransport(app=api_app)
    async with Api(transport=transport, base_url="http://test/api/v1/") as client:
        client.user, client.other_user = UserId.new(), UserId.new()
        async with isolated_session_factory.begin() as setup:
            setup.add_all(
                UserModel(
                    id=user.value,
                    email=f"{user}@example.test",
                    password_hash="hash",
                    is_active=True,
                    is_verified=True,
                    created_at=NOW,
                    updated_at=NOW,
                )
                for user in (client.user, client.other_user)
            )
        api_app.dependency_overrides[get_session] = session
        api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=client.user, roles=(Role.USER,), session_id=uuid4()
        )
        limiter.reset()
        try:
            yield client
        finally:
            limiter.reset()
            api_app.dependency_overrides.clear()


async def _stored(sessions: Sessions, user: UserId) -> Sequence[tuple[Any, ...]]:
    table = UserLessonProgressModel.__table__
    async with sessions() as session:
        rows = await session.execute(
            select(table).where(table.c.user_id == user.value).order_by(table.c.id)
        )
        return [tuple(row) for row in rows]


async def test_new_user_has_not_started_the_course(api: Api) -> None:
    progress = await api.course()

    assert progress == {
        "course_id": str(COURSE.id),
        "lesson_count": 3,
        "completed_lesson_count": 0,
        "next_lesson_id": str(NOTATION.id),
        "lessons": [
            {
                "lesson_id": str(item.id),
                "status": "NOT_STARTED",
                "started_at": None,
                "completed_at": None,
                "is_locked": item is not NOTATION,
            }
            for item in (NOTATION, CROSS, CORNERS)
        ],
    }
    assert await api.lesson(NOTATION) == progress["lessons"][0]


async def test_course_follows_the_opened_and_completed_lessons(api: Api) -> None:
    opened = await api.open(NOTATION)
    completed = await api.complete(NOTATION)
    started = await api.open(CROSS)

    assert (opened["status"], opened["completed_at"]) == ("IN_PROGRESS", None)
    assert completed["status"] == "COMPLETED"
    # Completing the lesson keeps the time it was opened.
    assert completed["started_at"] == opened["started_at"]
    started_at, completed_at = (
        datetime.fromisoformat(completed[field])
        for field in ("started_at", "completed_at")
    )
    assert started_at.utcoffset() is not None
    assert started_at < completed_at
    assert await api.lesson(NOTATION) == completed
    progress = await api.course()
    assert progress["lessons"][:2] == [completed, started]
    assert progress["completed_lesson_count"] == 1
    assert progress["next_lesson_id"] == str(CROSS.id)


async def test_all_courses_have_the_same_progress_as_each_of_them(
    api: Api, isolated_session_factory: Sessions
) -> None:
    pairs, slots = lesson("Pairs"), lesson("Slots")
    other = course(section(pairs, slots), title="CFOP", position=2)
    await import_courses(isolated_session_factory, COURSE, other)
    await api.complete(NOTATION)
    await api.open(pairs)

    courses = _json(await api.get("learning/progress"))["items"]

    assert courses == [await api.course(), await api.course(other)]
    # The other tests expect only their own course.
    await import_courses(isolated_session_factory, COURSE)


async def test_lessons_are_completed_one_by_one(
    api: Api, isolated_session_factory: Sessions
) -> None:
    await _assert_locked(api, CROSS, CORNERS)
    assert await _stored(isolated_session_factory, api.user) == []
    # Opening a lesson is not enough to go on.
    await api.open(NOTATION)
    await _assert_locked(api, CROSS, CORNERS)

    await api.complete(NOTATION)
    await _assert_locked(api, CORNERS)
    # Completed without having reported that it was opened.
    await api.complete(CROSS)
    # The first lesson of the next section.
    await api.complete(CORNERS)

    progress = await api.course()
    assert progress["completed_lesson_count"] == 3
    assert progress["next_lesson_id"] is None
    assert not any(item["is_locked"] for item in progress["lessons"])


async def _assert_locked(api: Api, *lessons: AuthoredLesson) -> None:
    for item in lessons:
        for response in (
            await api.put(f"lessons/{item.id}/progress"),
            await api.post(f"lessons/{item.id}/complete"),
        ):
            assert response.status_code == 409
        progress = await api.lesson(item)
        assert (progress["status"], progress["is_locked"]) == ("NOT_STARTED", True)


async def test_repeating_a_completion_changes_nothing(
    api: Api, isolated_session_factory: Sessions
) -> None:
    completed = await api.complete(NOTATION)
    stored = await _stored(isolated_session_factory, api.user)

    assert await api.complete(NOTATION) == completed
    assert await api.open(NOTATION) == completed

    assert await _stored(isolated_session_factory, api.user) == stored


async def test_requests_sent_at_once_store_one_completion(
    api: Api, isolated_session_factory: Sessions
) -> None:
    answers = await asyncio.gather(
        *(api.complete(NOTATION) for _ in range(5)),
        *(api.open(NOTATION) for _ in range(3)),
    )

    assert len({answer["completed_at"] for answer in answers[:5]}) == 1
    assert await api.lesson(NOTATION) == answers[0]
    assert len(await _stored(isolated_session_factory, api.user)) == 1


async def test_completion_uses_the_record_of_a_simultaneous_first_request(
    api: Api, isolated_session_factory: Sessions
) -> None:
    record = _record(user_id=api.user.value, lesson_id=NOTATION.id)
    async with isolated_session_factory() as other_request:
        other_request.add(record)
        await other_request.flush()
        completion = await _start_blocked(api.complete(NOTATION), other_request)
        await other_request.commit()

    assert (await completion)["status"] == "COMPLETED"
    [stored] = await _stored(isolated_session_factory, api.user)
    assert stored[0] == record.id


async def test_first_of_two_simultaneous_completions_wins(
    api: Api, isolated_session_factory: Sessions
) -> None:
    await api.open(NOTATION)
    async with isolated_session_factory() as other_request:
        # The other completion has read the record, but not saved it yet.
        records = await other_request.scalars(
            select(UserLessonProgressModel)
            .where(UserLessonProgressModel.user_id == api.user.value)
            .with_for_update()
        )
        record = records.one()
        completion = await _start_blocked(api.complete(NOTATION), other_request)
        record.status, record.completed_at = "COMPLETED", NOW
        await other_request.commit()

    assert datetime.fromisoformat((await completion)["completed_at"]) == NOW


async def _start_blocked(
    request: Coroutine[Any, Any, dict[str, Any]], other_request: AsyncSession
) -> asyncio.Task[dict[str, Any]]:
    """Send the request and return once it waits for ``other_request``."""
    task = asyncio.create_task(request)
    waiting = text(
        "SELECT EXISTS (SELECT FROM pg_locks"
        " WHERE NOT granted AND locktype = 'transactionid')"
    )
    async with asyncio.timeout(10):
        while not await other_request.scalar(waiting):
            await asyncio.sleep(0.05)
    return task


async def test_users_have_separate_progress(
    api: Api, isolated_session_factory: Sessions
) -> None:
    completed = await api.complete(NOTATION)
    stored = await _stored(isolated_session_factory, api.user)
    owner, api.user = api.user, api.other_user

    assert (await api.course())["completed_lesson_count"] == 0
    assert (await api.lesson(NOTATION))["status"] == "NOT_STARTED"
    await _assert_locked(api, CROSS)
    assert (await api.open(NOTATION))["status"] == "IN_PROGRESS"

    api.user = owner
    assert await api.lesson(NOTATION) == completed
    assert await _stored(isolated_session_factory, owner) == stored


async def test_unavailable_content_has_no_progress(
    api: Api, isolated_session_factory: Sessions
) -> None:
    draft = lesson("Draft", status=PublicationStatus.DRAFT)
    hidden = lesson("Hidden", status=PublicationStatus.DRAFT)
    empty_course = course(section(draft), position=2)
    hidden_course = course(section(hidden), status=PublicationStatus.DRAFT, position=3)
    await import_courses(isolated_session_factory, COURSE, empty_course, hidden_course)

    for lesson_id in (draft.id, hidden.id, uuid4()):
        for response in (
            await api.get(f"lessons/{lesson_id}/progress"),
            await api.put(f"lessons/{lesson_id}/progress"),
            await api.post(f"lessons/{lesson_id}/complete"),
        ):
            assert response.status_code == 404
    for course_id in (hidden_course.id, uuid4()):
        response = await api.get(f"courses/{course_id}/progress")
        assert response.status_code == 404
    assert await _stored(isolated_session_factory, api.user) == []
    empty = await api.course(empty_course)
    assert (empty["lessons"], empty["next_lesson_id"]) == ([], None)


async def test_progress_returns_with_a_withdrawn_lesson(
    api: Api, isolated_session_factory: Sessions
) -> None:
    withdrawn, kept = lesson("Withdrawn"), lesson("Kept")
    group = section(withdrawn, kept)
    full = course(group, position=2)
    reduced = replace(full, sections=(replace(group, lessons=(kept,)),))
    await import_courses(isolated_session_factory, COURSE, full)
    completed = await api.complete(withdrawn)

    await import_courses(isolated_session_factory, COURSE, reduced)

    progress = await api.course(full)
    assert [item["lesson_id"] for item in progress["lessons"]] == [str(kept.id)]
    assert (progress["lesson_count"], progress["completed_lesson_count"]) == (1, 0)

    await import_courses(isolated_session_factory, COURSE, full)

    assert await api.lesson(withdrawn) == completed
    assert (await api.course(full))["completed_lesson_count"] == 1


async def test_locks_follow_changes_of_the_course(
    api: Api, isolated_session_factory: Sessions
) -> None:
    first, second = lesson("First"), lesson("Second")
    group = section(first, second)
    full = course(group, position=2)
    reduced = replace(full, sections=(replace(group, lessons=(second,)),))
    await import_courses(isolated_session_factory, COURSE, full)
    await _assert_locked(api, second)

    # Without the first lesson, the second one is the next.
    await import_courses(isolated_session_factory, COURSE, reduced)
    completed = await api.complete(second)

    # A lesson added before a completed one does not lock it again.
    await import_courses(isolated_session_factory, COURSE, full)
    assert await api.open(second) == completed
    assert (await api.course(full))["next_lesson_id"] == str(first.id)


async def test_streak_follows_the_days_of_the_users_progress(
    api: Api, isolated_session_factory: Sessions
) -> None:
    withdrawn = lesson("Withdrawn")
    extra = course(section(withdrawn), position=2)
    await import_courses(isolated_session_factory, COURSE, extra)
    now = datetime.now(UTC)
    # A zone where it is about noon, so that no day ends during the test. The
    # sign is inverted in these names: Etc/GMT+2 is two hours behind UTC.
    params = {"time_zone": f"Etc/GMT{now.hour - 12:+d}"}
    async with isolated_session_factory.begin() as session:
        for item, days in ((withdrawn, 2), (NOTATION, 1)):
            at = now - timedelta(days=days)
            session.add(
                _record(
                    user_id=api.user.value,
                    lesson_id=item.id,
                    created_at=at,
                    updated_at=at,
                )
            )
    await import_courses(isolated_session_factory, COURSE)

    before = _json(await api.get("learning/streak", params=params))
    await api.complete(NOTATION)
    after = _json(await api.get("learning/streak", params=params))
    api.user = api.other_user
    other = _json(await api.get("learning/streak", params=params))

    assert before == {"day_count": 2, "includes_today": False}
    assert after == {"day_count": 3, "includes_today": True}
    assert other == {"day_count": 0, "includes_today": False}


async def test_deleting_the_account_deletes_its_progress(
    api: Api, isolated_session_factory: Sessions
) -> None:
    await api.complete(NOTATION)

    async with isolated_session_factory.begin() as session:
        await session.execute(delete(UserModel).where(UserModel.id == api.user.value))

    assert await _stored(isolated_session_factory, api.user) == []


@pytest.mark.parametrize(
    ("status", "completed_at"),
    [("COMPLETED", None), ("IN_PROGRESS", NOW), ("NOT_STARTED", None)],
)
async def test_database_rejects_contradictory_progress(
    api: Api,
    isolated_session_factory: Sessions,
    status: str,
    completed_at: datetime | None,
) -> None:
    with pytest.raises(IntegrityError):
        async with isolated_session_factory.begin() as session:
            session.add(
                _record(
                    user_id=api.user.value,
                    lesson_id=CROSS.id,
                    status=status,
                    completed_at=completed_at,
                )
            )


def _record(**values: Any) -> UserLessonProgressModel:
    defaults = {
        "id": uuid4(),
        "status": "IN_PROGRESS",
        "completed_at": None,
        "created_at": NOW,
        "updated_at": NOW,
    }
    return UserLessonProgressModel(**(defaults | values))
