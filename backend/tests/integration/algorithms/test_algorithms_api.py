"""The algorithm endpoints against PostgreSQL."""

import asyncio
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

import httpx2
import pytest
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.rate_limiting import limiter
from src.infrastructure.database.session import get_session
from src.main import api_app
from src.modules.algorithms.infrastructure.models import (
    AlgorithmAttemptModel,
    CaseMarkModel,
)
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.models import UserModel
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
)
from src.shared.domain import UserId

type Sessions = async_sessionmaker[AsyncSession]

pytestmark = pytest.mark.anyio

ALGORITHMS = "/api/v1/algorithms"
NOW = datetime(2026, 12, 25, 12, tzinfo=UTC)


def _attempts(case_id: str) -> str:
    return f"{ALGORITHMS}/{case_id}/attempts"


class Api(httpx2.AsyncClient):
    """Client whose requests are authenticated as ``user``."""

    user: UserId
    other_user: UserId

    async def save(self, case_id: str = "pll-t", **values: Any) -> dict[str, Any]:
        response = await self.post(_attempts(case_id), json=_body(**values))
        assert response.status_code == 201, response.text
        return response.json()

    async def attempts(self, case_id: str = "pll-t", **params: Any) -> dict[str, Any]:
        response = await self.get(_attempts(case_id), params=params)
        assert response.status_code == 200, response.text
        return response.json()

    async def best_times(self) -> list[dict[str, Any]]:
        response = await self.get(f"{ALGORITHMS}/best-times")
        assert response.status_code == 200, response.text
        return response.json()["items"]

    async def slowest(self) -> list[tuple[str, int]]:
        response = await self.get(f"{ALGORITHMS}/slowest")
        assert response.status_code == 200, response.text
        items = response.json()["items"]
        return [(item["case_id"], item["average_ms"]) for item in items]

    async def set_mark(self, case_id: str, mark: str | None) -> None:
        path = f"{ALGORITHMS}/{case_id}/mark"
        response = await (
            self.put(path, json={"mark": mark}) if mark else self.delete(path)
        )
        assert response.status_code == 204, response.text

    async def marks(self) -> dict[str, str]:
        response = await self.get(f"{ALGORITHMS}/marks")
        assert response.status_code == 200, response.text
        return {item["case_id"]: item["mark"] for item in response.json()["items"]}

    async def choose(self, case_id: str, moves: str | None) -> None:
        path = f"{ALGORITHMS}/{case_id}/choice"
        response = await (
            self.put(path, json={"moves": moves}) if moves else self.delete(path)
        )
        assert response.status_code == 204, response.text

    async def choices(self) -> dict[str, str]:
        response = await self.get(f"{ALGORITHMS}/choices")
        assert response.status_code == 200, response.text
        return {item["case_id"]: item["moves"] for item in response.json()["items"]}


def _body(**values: Any) -> dict[str, Any]:
    return {
        "id": str(uuid4()),
        "duration_ms": 3_340,
        "performed_at": "2026-12-25T12:00:00Z",
    } | values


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
    async with Api(transport=transport, base_url="http://test") as client:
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


async def test_nothing_is_listed_before_the_first_attempt(api: Api) -> None:
    assert await api.attempts() == {"items": [], "attempt_count": 0, "best_ms": None}
    assert await api.best_times() == []


async def test_saved_attempt_is_listed(api: Api) -> None:
    saved = await api.save(performed_at="2026-12-25T14:00:00.123+02:00")

    assert saved["performed_at"] == "2026-12-25T12:00:00.123000Z"
    assert (saved["case_id"], saved["duration_ms"]) == ("pll-t", 3_340)
    assert await api.attempts() == {
        "items": [saved],
        "attempt_count": 1,
        "best_ms": 3_340,
    }


async def test_newest_attempts_come_first_and_the_best_counts_all(api: Api) -> None:
    newest = await api.save(duration_ms=4_000, performed_at="2026-12-25T12:02:00Z")
    # Saved later, for example after a lost connection, but done earlier.
    await api.save(duration_ms=2_410, performed_at="2026-12-25T12:00:00Z")
    middle = await api.save(duration_ms=5_000, performed_at="2026-12-25T12:01:00Z")

    assert await api.attempts(limit=2) == {
        "items": [newest, middle],
        "attempt_count": 3,
        "best_ms": 2_410,
    }


async def test_twelve_attempts_are_listed_by_default(api: Api) -> None:
    for minute in range(13):
        await api.save(performed_at=f"2026-12-25T12:{minute:02}:00Z")

    attempts = await api.attempts()

    assert len(attempts["items"]) == 12
    assert attempts["attempt_count"] == 13


async def test_best_times_have_every_case_tried(api: Api) -> None:
    await api.save(duration_ms=3_000)
    await api.save(duration_ms=2_410)
    await api.save("oll-27", duration_ms=1_200)

    assert await api.best_times() == [
        {"case_id": "oll-27", "best_ms": 1_200, "attempt_count": 1},
        {"case_id": "pll-t", "best_ms": 2_410, "attempt_count": 2},
    ]


async def test_slowest_cases_come_first_with_their_mean_time(api: Api) -> None:
    assert await api.slowest() == []

    await api.save("pll-t", duration_ms=2_000)
    await api.save("pll-t", duration_ms=2_001)
    await api.save("oll-27", duration_ms=1_200)
    await api.save("pll-ga", duration_ms=4_000)

    assert await api.slowest() == [
        ("pll-ga", 4_000),
        # Half a millisecond is rounded up.
        ("pll-t", 2_001),
        ("oll-27", 1_200),
    ]


async def test_only_the_newest_attempts_make_a_case_slow(api: Api) -> None:
    for minute in range(5):
        await api.save(duration_ms=2_000, performed_at=f"2026-12-25T12:0{minute}:00Z")
    # Saved last but done first, before the case went well.
    await api.save(duration_ms=60_000, performed_at="2026-12-24T12:00:00Z")
    await api.save("pll-ga", duration_ms=3_000)

    assert await api.slowest() == [("pll-ga", 3_000), ("pll-t", 2_000)]


async def test_no_more_than_five_slowest_cases_are_listed(api: Api) -> None:
    for number in range(1, 8):
        await api.save(f"oll-{number}", duration_ms=number * 1_000)

    slowest = await api.slowest()

    assert [case_id for case_id, _ in slowest] == [
        "oll-7",
        "oll-6",
        "oll-5",
        "oll-4",
        "oll-3",
    ]


async def test_repeated_save_returns_the_stored_attempt(api: Api) -> None:
    saved = await api.save()

    repeated = await api.post(
        _attempts("pll-t"), json=_body(id=saved["id"], duration_ms=1)
    )

    assert repeated.status_code == 200
    assert repeated.json() == saved
    assert (await api.attempts())["attempt_count"] == 1


async def test_id_of_an_attempt_at_another_case_is_not_available(api: Api) -> None:
    saved = await api.save()

    response = await api.post(_attempts("oll-27"), json=_body(id=saved["id"]))

    assert response.status_code == 409
    assert (await api.attempts("oll-27"))["attempt_count"] == 0


async def test_simultaneous_saves_store_one_attempt(
    api: Api, isolated_session_factory: Sessions
) -> None:
    body = _body()

    responses = await asyncio.gather(
        *(api.post(_attempts("pll-t"), json=body) for _ in range(4))
    )

    assert sorted(response.status_code for response in responses) == [
        200,
        200,
        200,
        201,
    ]
    assert await _count(isolated_session_factory, api.user) == 1


async def test_attempt_of_another_user_is_never_shown(api: Api) -> None:
    saved = await api.save()
    api.user, api.other_user = api.other_user, api.user

    assert (await api.attempts())["attempt_count"] == 0
    assert await api.best_times() == []
    response = await api.post(_attempts("pll-t"), json=_body(id=saved["id"]))
    assert response.status_code == 409


async def test_deleting_the_account_deletes_its_attempts(
    api: Api, isolated_session_factory: Sessions
) -> None:
    await api.save()

    async with isolated_session_factory.begin() as session:
        await session.execute(delete(UserModel).where(UserModel.id == api.user.value))

    assert await _count(isolated_session_factory, api.user) == 0


async def test_a_case_has_the_mark_that_was_set_last(api: Api) -> None:
    assert await api.marks() == {}

    await api.set_mark("pll-t", "LEARNING")
    await api.set_mark("oll-27", "LEARNED")
    await api.set_mark("pll-t", "LEARNED")

    assert await api.marks() == {"oll-27": "LEARNED", "pll-t": "LEARNED"}


async def test_a_mark_can_be_taken_away_more_than_once(api: Api) -> None:
    await api.set_mark("pll-t", "LEARNING")
    await api.set_mark("pll-y", "LEARNING")

    await api.set_mark("pll-t", None)
    await api.set_mark("pll-t", None)

    assert await api.marks() == {"pll-y": "LEARNING"}


async def test_the_same_mark_again_keeps_its_time(
    api: Api, isolated_session_factory: Sessions
) -> None:
    async def marked_at() -> datetime | None:
        async with isolated_session_factory() as session:
            return await session.scalar(
                select(CaseMarkModel.marked_at).where(
                    CaseMarkModel.user_id == api.user.value
                )
            )

    await api.set_mark("pll-t", "LEARNING")
    first = await marked_at()
    await api.set_mark("pll-t", "LEARNING")
    assert await marked_at() == first

    await api.set_mark("pll-t", "LEARNED")
    assert await marked_at() != first


async def test_marks_of_another_user_are_neither_shown_nor_changed(api: Api) -> None:
    await api.set_mark("pll-t", "LEARNING")
    api.user, api.other_user = api.other_user, api.user

    assert await api.marks() == {}
    await api.set_mark("pll-t", None)

    api.user, api.other_user = api.other_user, api.user
    assert await api.marks() == {"pll-t": "LEARNING"}


async def test_a_case_has_the_algorithm_that_was_chosen_last(api: Api) -> None:
    assert await api.choices() == {}

    await api.choose("pll-t", "R U R'")
    await api.choose("f2l-1", "R' F R F'")
    await api.choose("pll-t", "R2 U R2")

    assert await api.choices() == {"f2l-1": "R' F R F'", "pll-t": "R2 U R2"}


async def test_a_choice_can_be_taken_back_more_than_once(api: Api) -> None:
    await api.choose("pll-t", "R U R'")
    await api.choose("pll-y", "F R' F")

    await api.choose("pll-t", None)
    await api.choose("pll-t", None)

    assert await api.choices() == {"pll-y": "F R' F"}


async def test_choices_of_another_user_are_neither_shown_nor_changed(
    api: Api,
) -> None:
    await api.choose("pll-t", "R U R'")
    api.user, api.other_user = api.other_user, api.user

    assert await api.choices() == {}
    await api.choose("pll-t", None)

    api.user, api.other_user = api.other_user, api.user
    assert await api.choices() == {"pll-t": "R U R'"}


async def _count(sessions: Sessions, user: UserId) -> int:
    async with sessions() as session:
        count = await session.scalar(
            select(func.count())
            .select_from(AlgorithmAttemptModel)
            .where(AlgorithmAttemptModel.user_id == user.value)
        )
    return count or 0
