"""The settings endpoints against PostgreSQL."""

import asyncio
from collections.abc import AsyncIterator, Coroutine
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

import httpx2
import pytest
from sqlalchemy import delete, select, text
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
from src.modules.user_profiles.infrastructure.models import UserSettingsModel
from src.shared.domain import UserId
from tests.integration.isolated_database import isolated_database

type Sessions = async_sessionmaker[AsyncSession]

pytestmark = pytest.mark.anyio

NOW = datetime(2026, 12, 23, 12, tzinfo=UTC)
DEFAULTS = {
    "inspection": "OFF",
    "inspection_alerts": True,
    "inspection_countdown": True,
    "time_penalties": "INSPECTION_AND_MANUAL",
    "hold_duration_ms": 300,
    "stop_trigger": "ANY_KEY",
    "timed_steps": "OFF",
    "time_precision": "CENTISECONDS",
    "auto_save_solves": True,
    "theme": "DEVICE",
    "language": None,
    "starting_point": None,
}


@pytest.fixture(scope="module")
async def isolated_session_factory() -> AsyncIterator[Sessions]:
    # Shared by the module, because creating all tables takes seconds. Every
    # test creates its own users.
    async with isolated_database() as engine:
        yield async_sessionmaker(engine, expire_on_commit=False)


class Api(httpx2.AsyncClient):
    """Client whose requests are authenticated as ``user``."""

    user: UserId
    other_user: UserId

    async def settings(self) -> dict[str, Any]:
        return _json(await self.get("users/me/settings"))

    async def change(self, **settings: Any) -> dict[str, Any]:
        return _json(await self.patch("users/me/settings", json=settings))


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


async def _stored(sessions: Sessions, user: UserId) -> UserSettingsModel | None:
    async with sessions() as session:
        return await session.get(UserSettingsModel, user.value)


async def test_new_user_gets_the_defaults_without_a_record(
    api: Api, isolated_session_factory: Sessions
) -> None:
    assert await api.settings() == DEFAULTS
    assert await api.change() == DEFAULTS
    assert await _stored(isolated_session_factory, api.user) is None


async def test_changes_are_stored_and_keep_the_other_settings(
    api: Api, isolated_session_factory: Sessions
) -> None:
    first = await api.change(inspection="15S", auto_save_solves=False)
    second = await api.change(hold_duration_ms=0)

    assert first == DEFAULTS | {"inspection": "15S", "auto_save_solves": False}
    assert second == first | {"hold_duration_ms": 0}
    assert await api.settings() == second
    stored = await _stored(isolated_session_factory, api.user)
    assert stored is not None
    assert stored.settings_data == second
    assert stored.created_at < stored.updated_at


async def test_saving_the_same_values_keeps_updated_at(
    api: Api, isolated_session_factory: Sessions
) -> None:
    settings = await api.change(
        stop_trigger="SPACE", language="en", starting_point="ONE_MINUTE"
    )
    before = await _stored(isolated_session_factory, api.user)

    assert await api.change(**settings) == settings

    after = await _stored(isolated_session_factory, api.user)
    assert before is not None and after is not None
    assert after.updated_at == before.updated_at


async def test_invalid_change_stores_nothing(
    api: Api, isolated_session_factory: Sessions
) -> None:
    response = await api.patch(
        "users/me/settings", json={"inspection": "15S", "hold_duration_ms": 301}
    )

    assert response.status_code == 422
    assert await _stored(isolated_session_factory, api.user) is None


async def test_first_changes_sent_at_once_are_all_kept(api: Api) -> None:
    changes = {
        "inspection": "17S",
        "inspection_alerts": False,
        "inspection_countdown": False,
        "time_penalties": "MANUAL",
        "hold_duration_ms": 550,
        "stop_trigger": "SPACE",
        "timed_steps": "CROSS_F2L_LL",
        "time_precision": "MILLISECONDS",
        "auto_save_solves": False,
        "theme": "DARK",
        "language": "en",
        "starting_point": "TWENTY_SECONDS",
    }

    await asyncio.gather(*(api.change(**{key: changes[key]}) for key in changes))

    assert await api.settings() == changes


async def test_first_change_waits_for_a_simultaneous_first_change(
    api: Api, isolated_session_factory: Sessions
) -> None:
    async with isolated_session_factory() as other_request:
        other_request.add(
            UserSettingsModel(
                user_id=api.user.value,
                settings_data={"inspection": "15S"},
                created_at=NOW,
                updated_at=NOW,
            )
        )
        await other_request.flush()
        change = await _start_blocked(api.change(hold_duration_ms=550), other_request)
        await other_request.commit()

    expected = DEFAULTS | {"inspection": "15S", "hold_duration_ms": 550}
    assert await change == expected
    assert await api.settings() == expected


async def test_change_starts_from_what_a_simultaneous_one_stored(
    api: Api, isolated_session_factory: Sessions
) -> None:
    await api.change(inspection="17S")
    async with isolated_session_factory() as other_request:
        # The other change has read the record, but not saved it yet.
        model = await other_request.get(
            UserSettingsModel, api.user.value, with_for_update=True
        )
        assert model is not None
        change = await _start_blocked(api.change(hold_duration_ms=550), other_request)
        model.settings_data = model.settings_data | {"inspection": "15S"}
        await other_request.commit()

    assert await change == DEFAULTS | {"inspection": "15S", "hold_duration_ms": 550}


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


async def test_users_have_separate_settings(api: Api) -> None:
    owner = api.user
    changed = await api.change(time_precision="SECONDS")

    api.user = api.other_user
    assert await api.settings() == DEFAULTS
    await api.change(time_precision="MILLISECONDS")

    api.user = owner
    assert await api.settings() == changed


async def test_deleting_the_account_deletes_its_settings(
    api: Api, isolated_session_factory: Sessions
) -> None:
    await api.change(inspection="15S")

    async with isolated_session_factory.begin() as session:
        await session.execute(delete(UserModel).where(UserModel.id == api.user.value))

    assert await _stored(isolated_session_factory, api.user) is None
