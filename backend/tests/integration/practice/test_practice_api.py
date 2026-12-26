"""The practice endpoints against PostgreSQL."""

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
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.models import UserModel
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
)
from src.modules.practice.infrastructure.models import DrillResultModel
from src.shared.domain import UserId

type Sessions = async_sessionmaker[AsyncSession]

pytestmark = pytest.mark.anyio

RESULTS = "/api/v1/practice/results"
NOW = datetime(2026, 12, 25, 12, tzinfo=UTC)


class Api(httpx2.AsyncClient):
    """Client whose requests are authenticated as ``user``."""

    user: UserId
    other_user: UserId

    async def save(self, **values: Any) -> dict[str, Any]:
        response = await self.post(RESULTS, json=_body(**values))
        assert response.status_code == 201, response.text
        return response.json()

    async def latest(self) -> list[dict[str, Any]]:
        response = await self.get(f"{RESULTS}/latest")
        assert response.status_code == 200, response.text
        return response.json()["items"]


def _body(**values: Any) -> dict[str, Any]:
    return {
        "id": str(uuid4()),
        "drill": "NAME_THE_CASE",
        "attempt_count": 10,
        "success_count": 8,
        "average_ms": 3_000,
        "finished_at": "2026-12-25T12:00:00Z",
    } | values


def _one_algorithm(**values: Any) -> dict[str, Any]:
    return {
        "drill": "ONE_ALGORITHM",
        "case_id": "pll-t",
        "success_count": None,
        "average_ms": 3_340,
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


async def test_nothing_is_listed_before_the_first_drill(api: Api) -> None:
    assert await api.latest() == []


async def test_saved_result_is_the_latest_of_its_drill(api: Api) -> None:
    saved = await api.save(finished_at="2026-12-25T14:00:00.123+02:00")

    assert saved["finished_at"] == "2026-12-25T12:00:00.123000Z"
    assert (saved["success_count"], saved["attempt_count"]) == (8, 10)
    assert saved["case_id"] is None
    assert await api.latest() == [saved]


async def test_latest_has_the_newest_result_of_each_drill(api: Api) -> None:
    newest = await api.save(finished_at="2026-12-25T12:00:00Z")
    # Saved later, for example after a lost connection, but finished earlier.
    await api.save(finished_at="2026-12-24T12:00:00Z")
    algorithm = await api.save(**_one_algorithm())

    assert await api.latest() == [newest, algorithm]


async def test_repeated_save_returns_the_stored_result(api: Api) -> None:
    saved = await api.save()

    repeated = await api.post(RESULTS, json=_body(id=saved["id"], success_count=1))

    assert repeated.status_code == 200
    assert repeated.json() == saved


async def test_simultaneous_saves_store_one_result(
    api: Api, isolated_session_factory: Sessions
) -> None:
    body = _body()

    responses = await asyncio.gather(*(api.post(RESULTS, json=body) for _ in range(4)))

    assert sorted(response.status_code for response in responses) == [
        200,
        200,
        200,
        201,
    ]
    assert await _count(isolated_session_factory, api.user) == 1


async def test_result_of_another_user_is_never_shown(api: Api) -> None:
    saved = await api.save()
    api.user, api.other_user = api.other_user, api.user

    assert await api.latest() == []
    response = await api.post(RESULTS, json=_body(id=saved["id"]))
    assert response.status_code == 409


async def test_save_needs_what_the_drill_measures(
    api: Api, isolated_session_factory: Sessions
) -> None:
    for body in (
        _body(success_count=None),
        _body(success_count=11),
        _body(**_one_algorithm(case_id=None)),
        _body(drill="WHITE_CROSS"),
    ):
        response = await api.post(RESULTS, json=body)

        assert response.status_code == 422
        [detail] = response.json()["error"]["details"]
        assert detail["field"] == "drill"
    assert await _count(isolated_session_factory, api.user) == 0


async def test_deleting_the_account_deletes_its_results(
    api: Api, isolated_session_factory: Sessions
) -> None:
    await api.save()

    async with isolated_session_factory.begin() as session:
        await session.execute(delete(UserModel).where(UserModel.id == api.user.value))

    assert await _count(isolated_session_factory, api.user) == 0


async def _count(sessions: Sessions, user: UserId) -> int:
    async with sessions() as session:
        count = await session.scalar(
            select(func.count())
            .select_from(DrillResultModel)
            .where(DrillResultModel.user_id == user.value)
        )
    return count or 0
