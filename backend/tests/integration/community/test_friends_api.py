"""Friends, requests and invitation links against PostgreSQL."""

import asyncio
from collections.abc import AsyncIterator
from typing import Any

import pytest

from src.main import api_app
from src.modules.community.application import friend_service
from src.modules.identity.presentation.dependencies import (
    get_current_user,
    get_optional_user,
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


@pytest.fixture
async def yiheng(api: CommunityApi) -> UserId:
    return await api.add_person("yiheng")


@pytest.fixture
async def marta(api: CommunityApi) -> UserId:
    return await api.add_person("marta")


def _names(people: list[dict[str, Any]]) -> list[str]:
    return [person["username"] for person in people]


async def _friends(api: CommunityApi, user_id: UserId) -> list[str]:
    api.act_as(user_id)
    overview = await api.json("GET", "friends")
    return _names([friend["person"] for friend in overview["friends"]])


async def _link(api: CommunityApi, user_id: UserId) -> str:
    api.act_as(user_id)
    code: str = (await api.json("GET", "friends"))["link_code"]
    return code


async def _accept(api: CommunityApi, code: str) -> Any:
    return await api.json("POST", "friend-links/accept", json={"code": code})


async def test_two_users_are_friends_once_both_agree(
    api: CommunityApi, yiheng: UserId, marta: UserId
) -> None:
    api.act_as(yiheng)
    assert await api.json("GET", "friends/marta") == {"friendship": "NONE"}

    assert await api.json("PUT", "friends/marta") == {"friendship": "ASKED"}
    # Asking twice is asking once.
    assert await api.json("PUT", "friends/marta") == {"friendship": "ASKED"}

    overview = await api.json("GET", "friends")
    assert _names(overview["asked"]) == ["marta"]
    assert overview["friends"] == overview["requests"] == []

    api.act_as(marta)
    overview = await api.json("GET", "friends")
    assert _names(overview["requests"]) == ["yiheng"]
    assert await api.json("GET", "friend-requests") == {"count": 1}
    assert await api.json("GET", "friends/yiheng") == {"friendship": "ASKS_YOU"}
    assert await api.json("PUT", "friends/yiheng") == {"friendship": "FRIENDS"}

    assert await _friends(api, marta) == ["yiheng"]
    assert await api.json("GET", "friend-requests") == {"count": 0}
    assert await _friends(api, yiheng) == ["marta"]


async def test_friends_compare_their_best_results(
    api: CommunityApi, yiheng: UserId, marta: UserId
) -> None:
    await api.solve(yiheng, 9_000, 7_000, 8_000)
    await api.solve(marta, 12_000)
    api.act_as(yiheng)
    await api.json("PUT", "friends/marta")
    api.act_as(marta)
    await api.json("PUT", "friends/yiheng")
    # The user's own solves count at once.
    await api.solve(marta, 11_000)

    overview = await api.json("GET", "friends")

    assert overview["user"]["person"]["username"] == "marta"
    assert overview["user"]["bests"] == {"SINGLE": 11_000}
    assert [friend["bests"] for friend in overview["friends"]] == [{"SINGLE": 7_000}]


async def test_a_friendship_ends_for_both(
    api: CommunityApi, yiheng: UserId, marta: UserId
) -> None:
    code = await _link(api, yiheng)
    api.act_as(marta)
    await _accept(api, code)
    assert await _friends(api, yiheng) == ["marta"]

    await api.json("DELETE", "friends/marta")

    assert await _friends(api, yiheng) == []
    assert await _friends(api, marta) == []
    assert await api.json("GET", "friends/yiheng") == {"friendship": "NONE"}


async def test_a_refused_request_is_gone(
    api: CommunityApi, yiheng: UserId, marta: UserId
) -> None:
    api.act_as(yiheng)
    await api.json("PUT", "friends/marta")
    api.act_as(marta)

    await api.json("DELETE", "friends/yiheng")

    assert (await api.json("GET", "friends"))["requests"] == []
    api.act_as(yiheng)
    assert (await api.json("GET", "friends"))["asked"] == []


async def test_private_users_become_friends_with_a_link(api: CommunityApi) -> None:
    ada = await api.add_person("ada_private", is_public=False)
    ben = await api.add_person("ben_private", is_public=False)
    code = await _link(api, ada)
    # The same link until there is a new one.
    assert await _link(api, ada) == code

    api.act_as(ben)
    assert await api.status("GET", "people/ada_private") == 404
    assert (await api.json("POST", "friend-links/open", json={"code": code}))[
        "username"
    ] == "ada_private"
    accepted = await _accept(api, code)

    assert accepted["username"] == "ada_private"
    assert await api.status("GET", "people/ada_private") == 200
    assert await _friends(api, ada) == ["ben_private"]
    assert await api.status("GET", "people/ben_private") == 200
    # Nobody else learns anything of it.
    api.act_as(await api.add_person("stranger"))
    assert await api.status("GET", "people/ada_private") == 404
    assert await api.status("GET", "friends/ada_private") == 404
    assert await api.status("PUT", "friends/ada_private") == 404


async def test_who_is_asked_sees_who_asks(api: CommunityApi, marta: UserId) -> None:
    ada = await api.add_person("ada_private", is_public=False)
    api.act_as(ada)
    await api.json("PUT", "friends/marta")

    api.act_as(marta)
    assert await api.status("GET", "people/ada_private") == 200
    await api.json("DELETE", "friends/ada_private")
    assert await api.status("GET", "people/ada_private") == 404


async def test_a_private_profile_stays_closed_to_those_who_ask(
    api: CommunityApi, yiheng: UserId, marta: UserId
) -> None:
    """Asking must not open a profile that became private meanwhile."""
    api.act_as(yiheng)
    await api.json("PUT", "friends/marta")
    api.act_as(marta)
    await api.json("PATCH", "users/me", json={"is_public": False})

    api.act_as(yiheng)

    assert await api.status("GET", "people/marta") == 404
    assert (await api.json("GET", "friends"))["asked"] == []
    # The request is still open, and is shown again together with the profile.
    api.act_as(marta)
    assert _names((await api.json("GET", "friends"))["requests"]) == ["yiheng"]
    await api.json("PATCH", "users/me", json={"is_public": True})
    api.act_as(yiheng)
    assert _names((await api.json("GET", "friends"))["asked"]) == ["marta"]


async def test_a_new_link_replaces_the_old_one(
    api: CommunityApi, yiheng: UserId, marta: UserId
) -> None:
    old = await _link(api, yiheng)

    new = (await api.json("POST", "friend-links"))["link_code"]

    assert new != old
    assert await _link(api, yiheng) == new
    api.act_as(marta)
    assert await api.status("POST", "friend-links/open", json={"code": old}) == 404
    assert await api.status("POST", "friend-links/accept", json={"code": old}) == 404
    assert await api.status("POST", "friend-links/open", json={"code": new}) == 200


async def test_nobody_is_their_own_friend(api: CommunityApi, yiheng: UserId) -> None:
    code = await _link(api, yiheng)

    assert await api.status("PUT", "friends/yiheng") == 404
    assert await api.status("POST", "friend-links/accept", json={"code": code}) == 404
    assert await _friends(api, yiheng) == []


async def test_a_hidden_profile_is_hidden_from_friends_too(
    api: CommunityApi, yiheng: UserId, marta: UserId
) -> None:
    code = await _link(api, yiheng)
    api.act_as(marta)
    await _accept(api, code)

    api.act_as(await api.add_person("admin"), is_admin=True)
    await api.json("POST", "admin/people/yiheng/hide")

    assert await _friends(api, marta) == []
    assert await api.status("GET", "people/yiheng") == 404
    assert await api.status("POST", "friend-links/open", json={"code": code}) == 404


async def test_there_is_a_limit_to_the_friends_of_one_user(
    api: CommunityApi,
    yiheng: UserId,
    marta: UserId,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(friend_service, "MAX_FRIENDS", 1)
    code = await _link(api, yiheng)
    api.act_as(marta)
    await _accept(api, code)
    # Again is no second friend.
    await _accept(api, code)

    third = await api.add_person("third")
    api.act_as(third)

    assert await api.status("POST", "friend-links/accept", json={"code": code}) == 409
    # Not half a friendship either.
    assert await api.json("GET", "friends/yiheng") == {"friendship": "NONE"}
    api.act_as(yiheng)
    assert await api.status("PUT", "friends/third") == 409


async def test_a_link_that_is_opened_twice_at_once_works(
    api: CommunityApi, yiheng: UserId, marta: UserId
) -> None:
    code = await _link(api, yiheng)
    api.act_as(marta)

    answers = await asyncio.gather(
        *(
            api.status("POST", "friend-links/accept", json={"code": code})
            for _ in range(4)
        )
    )

    assert answers == [200] * 4
    assert await _friends(api, marta) == ["yiheng"]


async def test_visitors_see_who_invites_them_and_nothing_else(
    api: CommunityApi,
) -> None:
    ada = await api.add_person("ada_private", is_public=False)
    code = await _link(api, ada)
    api_app.dependency_overrides.pop(get_current_user)
    api_app.dependency_overrides.pop(get_optional_user)

    assert await api.json("POST", "friend-links/open", json={"code": code}) == {
        "username": "ada_private",
        "display_name": "Ada_Private",
        "avatar_media_id": None,
    }
    assert await api.status("GET", "people/ada_private") == 404
    # A token that is not valid is refused, not taken for a visitor.
    headers = {"Authorization": "Bearer nonsense"}
    assert await api.status("GET", "people/ada_private", headers=headers) == 401
    for method, path in [
        ("GET", "friends"),
        ("GET", "friends/ada_private"),
        ("PUT", "friends/ada_private"),
        ("DELETE", "friends/ada_private"),
        ("POST", "friend-links"),
        ("POST", "friend-links/accept"),
        ("GET", "friend-requests"),
    ]:
        assert await api.status(method, path) == 401


async def test_the_task_renews_private_users_with_friends(
    api: CommunityApi, isolated_session_factory: Sessions
) -> None:
    from src.composition.community import build_leaderboard_service

    ada = await api.add_person("ada_private", is_public=False)
    ben = await api.add_person("ben_private", is_public=False)
    code = await _link(api, ada)
    api.act_as(ben)
    await _accept(api, code)
    await api.solve(ada, 10_000)

    async with isolated_session_factory() as session:
        assert await build_leaderboard_service(session).renew_all() == 2

    overview = await api.json("GET", "friends")
    assert overview["friends"][0]["bests"] == {"SINGLE": 10_000}
    # They still have no place that others see.
    assert (await api.json("GET", "leaderboards/SINGLE"))["items"] == []


async def test_a_deleted_account_leaves_no_friend(
    api: CommunityApi, yiheng: UserId, marta: UserId
) -> None:
    from src.modules.identity.infrastructure.models import UserModel

    code = await _link(api, yiheng)
    api.act_as(marta)
    await _accept(api, code)

    async with api.sessions.begin() as session:
        await session.delete(await session.get_one(UserModel, yiheng.value))

    assert await _friends(api, marta) == []


async def test_the_data_export_names_the_friends(
    api: CommunityApi, yiheng: UserId, marta: UserId
) -> None:
    api.act_as(yiheng)
    await api.json("PUT", "friends/marta")

    exported = await api.json("GET", "users/me/data")

    assert [friend["username"] for friend in exported["friends"]] == ["marta"]
    assert exported["friends"][0]["created_at"] > NOW.isoformat()
