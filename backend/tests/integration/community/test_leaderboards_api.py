"""The leaderboards against PostgreSQL."""

from collections.abc import AsyncIterator, Collection
from typing import Any

import pytest
from sqlalchemy import update

from src.composition.community import build_leaderboard_service
from src.main import api_app
from src.modules.community.domain import FASTEST_COUNTED_MS
from src.modules.identity.presentation.dependencies import get_current_user
from src.modules.progression.infrastructure.models import AchievementAwardModel
from src.modules.user_profiles.domain import UserProfile
from src.modules.user_profiles.infrastructure.models import UserProfileModel
from src.modules.user_profiles.infrastructure.repositories import (
    SqlAlchemyUserProfileRepository,
)
from src.shared.domain import UserId
from tests.integration.community.community_api import (
    NOW,
    CommunityApi,
    Sessions,
    community_api,
)

pytestmark = pytest.mark.anyio


@pytest.fixture
async def api(isolated_session_factory: Sessions) -> AsyncIterator[CommunityApi]:
    async with community_api(isolated_session_factory) as client:
        yield client


async def _renew(api: CommunityApi) -> int:
    async with api.sessions() as session:
        return await build_leaderboard_service(session).renew_all()


async def _board(api: CommunityApi, board: str) -> list[tuple[int, str, int]]:
    items = (await api.json("GET", f"leaderboards/{board}"))["items"]
    return [
        (item["place"], item["person"]["username"], item["value"]) for item in items
    ]


async def _own(api: CommunityApi, board: str) -> Any:
    return await api.json("GET", f"leaderboards/{board}/me")


async def test_the_best_times_are_ranked(api: CommunityApi) -> None:
    for username, *times in (
        ("fast", 7_000, 9_000, 8_000, 8_500, 20_000),
        ("slow", 30_000, 31_000),
        ("same", 7_000),
        ("none",),
    ):
        user_id = await api.add_person(username)
        if times:
            await api.solve(user_id, *times)

    assert await _renew(api) == 4

    # Visitors see them as well.
    api_app.dependency_overrides.pop(get_current_user)
    singles = await _board(api, "SINGLE")
    assert sorted(singles[:2]) == [(1, "fast", 7_000), (1, "same", 7_000)]
    # Two share the first place, so there is no second one.
    assert singles[2:] == [(3, "slow", 30_000)]
    assert await _board(api, "AO5") == [(1, "fast", 8_500)]
    assert await _board(api, "AO100") == []


async def test_only_times_of_the_usual_cube_are_ranked(api: CommunityApi) -> None:
    user_id = await api.add_person("small")
    await api.solve(user_id, 3_000, 3_100, 3_200, puzzle="CUBE_2")
    await _renew(api)
    assert await _board(api, "SINGLE") == []

    await api.solve(user_id, 12_000)
    await _renew(api)

    assert await _board(api, "SINGLE") == [(1, "small", 12_000)]
    person = await api.json("GET", "people/small")
    assert "12000" in str(person) and "3000" not in str(person)


async def test_only_visible_profiles_are_ranked(api: CommunityApi) -> None:
    for username, visibility in (
        ("public", {"is_public": True}),
        ("private", {"is_public": False}),
        ("hidden", {"is_public": True, "hidden_at": NOW}),
    ):
        await api.solve(await api.add_person(username, **visibility), 10_000)
    await _renew(api)

    assert await _board(api, "SINGLE") == [(1, "public", 10_000)]


async def test_a_profile_leaves_the_board_as_soon_as_it_is_private(
    api: CommunityApi,
) -> None:
    user_id = await api.add_person("fast")
    await api.solve(user_id, 10_000)
    await api.solve(await api.add_person("slow"), 20_000)
    await _renew(api)
    api.act_as(user_id)

    await api.json("PATCH", "users/me", json={"is_public": False})

    assert await _board(api, "SINGLE") == [(1, "slow", 20_000)]
    assert await _own(api, "SINGLE") == {
        "is_visible": False,
        "place": None,
        "value": None,
    }

    # Nothing is kept about them after the next run.
    assert await _renew(api) == 1
    await api.json("PATCH", "users/me", json={"is_public": True})
    assert await _board(api, "SINGLE") == [(1, "slow", 20_000)]


async def test_a_profile_that_becomes_private_meanwhile_is_left_out(
    api: CommunityApi, monkeypatch: pytest.MonkeyPatch
) -> None:
    await api.solve(await api.add_person("fast"), 10_000)
    await api.solve(await api.add_person("slow"), 20_000)
    await _renew(api)
    find = SqlAlchemyUserProfileRepository.list_by_user_ids

    async def hide_one_first(
        profiles: SqlAlchemyUserProfileRepository, user_ids: Collection[UserId]
    ) -> list[UserProfile]:
        async with api.sessions.begin() as session:
            await session.execute(
                update(UserProfileModel)
                .where(UserProfileModel.username == "fast")
                .values(is_public=False)
            )
        return await find(profiles, user_ids)

    monkeypatch.setattr(
        SqlAlchemyUserProfileRepository, "list_by_user_ids", hide_one_first
    )

    assert [name for _, name, _ in await _board(api, "SINGLE")] == ["slow"]


async def test_users_see_their_own_place_at_once(api: CommunityApi) -> None:
    await api.solve(await api.add_person("fast"), 10_000)
    await _renew(api)
    user_id = await api.add_person("reader")
    api.act_as(user_id)
    assert await _own(api, "SINGLE") == {
        "is_visible": True,
        "place": None,
        "value": None,
    }

    await api.solve(user_id, 12_000)

    assert await _own(api, "SINGLE") == {
        "is_visible": True,
        "place": 2,
        "value": 12_000,
    }
    assert (2, "reader", 12_000) in await _board(api, "SINGLE")


async def test_a_deleted_solve_leaves_the_board(api: CommunityApi) -> None:
    user_id = await api.add_person("reader")
    api.act_as(user_id)
    await api.solve(user_id, 12_000)
    await _own(api, "SINGLE")

    (solve,) = (await api.json("GET", "solves"))["items"]
    await api.json("DELETE", f"solves/{solve['id']}")
    await _renew(api)

    assert await _board(api, "SINGLE") == []


async def test_times_that_nobody_can_reach_do_not_count(api: CommunityApi) -> None:
    user_id = await api.add_person("reader")
    # The timer was stopped by accident in between.
    await api.solve(user_id, 9_000, 9_000, 300, 9_000, 9_000, 9_000)
    api.act_as(user_id)

    assert (await _own(api, "SINGLE"))["value"] == 9_000
    assert (await _own(api, "AO5"))["value"] == 9_000

    await api.solve(user_id, FASTEST_COUNTED_MS)
    assert (await _own(api, "SINGLE"))["value"] == FASTEST_COUNTED_MS


async def test_the_most_stars_come_first(api: CommunityApi) -> None:
    for username, achievements in (
        ("one", ["FIRST_SOLVE"]),
        ("two", ["FIRST_SOLVE", "SUB_60"]),
        ("none", []),
    ):
        user_id = await api.add_person(username)
        await api.store(
            *(
                AchievementAwardModel(
                    user_id=user_id.value,
                    achievement=achievement,
                    earned_at=NOW,
                    created_at=NOW,
                )
                for achievement in achievements
            )
        )
    await _renew(api)

    board = await _board(api, "STARS")
    assert [(place, username) for place, username, _ in board] == [
        (1, "two"),
        (2, "one"),
    ]
    assert board[0][2] > board[1][2] == 10


async def test_an_unknown_board_is_refused(api: CommunityApi) -> None:
    api.act_as(UserId.new())
    assert await api.status("GET", "leaderboards/LUCK") == 422
