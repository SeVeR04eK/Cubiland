"""Public profiles, reports and moderation against PostgreSQL."""

from collections.abc import AsyncIterator

import pytest

from src.main import api_app
from src.modules.identity.presentation.dependencies import (
    get_current_user,
    get_optional_user,
)
from src.modules.progression.infrastructure.models import AchievementAwardModel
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
        client.act_as(await client.add_person("reader", is_public=False))
        yield client


async def test_visitors_see_a_public_profile(api: CommunityApi) -> None:
    yiheng = await api.add_person("yiheng", bio="CFOP")
    await api.solve(yiheng, 9_000, 7_000, 8_000)
    await api.store(
        AchievementAwardModel(
            user_id=yiheng.value,
            achievement="FIRST_SOLVE",
            earned_at=NOW,
            created_at=NOW,
        )
    )
    # Without this, the request would need a token.
    api_app.dependency_overrides.pop(get_current_user)
    api_app.dependency_overrides.pop(get_optional_user)

    # As on a business card: the case does not matter.
    profile = await api.json("GET", "people/Yiheng")

    assert profile == {
        "username": "yiheng",
        "display_name": "Yiheng",
        "avatar_media_id": None,
        "bio": "CFOP",
        "created_at": "2026-12-26T12:00:00Z",
        "solve_count": 3,
        "best_times": [
            {"metric": "SINGLE", "time_ms": 7_000},
            {"metric": "MO3", "time_ms": 8_000},
        ],
        "stars": 10,
        "level": 1,
        "achievements": [
            {"achievement": "FIRST_SOLVE", "earned_at": "2026-12-26T12:00:00Z"}
        ],
    }


@pytest.mark.parametrize("username", ["private", "hidden", "nobody", "x", "a%00b"])
async def test_nobody_learns_whether_there_is_a_private_profile(
    api: CommunityApi, username: str
) -> None:
    await api.add_person("private", is_public=False)
    await api.add_person("hidden", hidden_at=NOW)

    assert await api.status("GET", f"people/{username}") == 404
    report = {"text": "Rude"}
    assert await api.status("POST", f"people/{username}/report", json=report) == 404


async def test_users_choose_whether_others_see_them(api: CommunityApi) -> None:
    assert (await api.json("GET", "people/me"))["username"] == "reader"
    assert await api.status("GET", "people/reader") == 404

    profile = await api.json("PATCH", "users/me", json={"is_public": True})

    assert (profile["is_public"], profile["is_hidden"]) == (True, False)
    assert await api.status("GET", "people/reader") == 200
    await api.json("PATCH", "users/me", json={"is_public": False})
    assert await api.status("GET", "people/reader") == 404
    assert await api.status("PATCH", "users/me", json={"is_public": None}) == 422


async def _report(api: CommunityApi, username: str, text: str) -> None:
    await api.json("POST", f"people/{username}/report", json={"text": text})


async def test_an_administrator_hides_a_reported_profile(api: CommunityApi) -> None:
    rude = await api.add_person("rude", bio="Rude words")
    await _report(api, "rude", "The name")
    # The second one takes the place of the first.
    await _report(api, "rude", " The text ")
    api.act_as(UserId.new(), is_admin=True)

    (report,) = (await api.json("GET", "admin/reports"))["items"]
    assert report["person"]["username"] == "rude"
    assert report["person"]["bio"] == "Rude words"
    assert (report["text"], report["reported_by"]) == ("The text", "reader")

    await api.json("POST", "admin/people/rude/hide")

    assert (await api.json("GET", "admin/reports"))["items"] == []
    (hidden,) = (await api.json("GET", "admin/people/hidden"))["items"]
    assert hidden["username"] == "rude" and hidden["hidden_at"]
    assert await api.status("GET", "people/rude") == 404

    # The owner sees why nobody finds the profile, and cannot change it back.
    api.act_as(rude)
    profile = await api.json("PATCH", "users/me", json={"is_public": True})
    assert profile["is_hidden"] is True
    assert await api.status("GET", "people/rude") == 404
    assert (await api.json("GET", "people/me"))["username"] == "rude"

    api.act_as(UserId.new(), is_admin=True)
    await api.json("POST", "admin/people/rude/unhide")
    assert await api.status("GET", "people/rude") == 200


async def test_an_administrator_dismisses_a_report(api: CommunityApi) -> None:
    await api.add_person("fine")
    await _report(api, "fine", "Too fast")
    api.act_as(UserId.new(), is_admin=True)
    (report,) = (await api.json("GET", "admin/reports"))["items"]

    await api.json("DELETE", f"admin/reports/{report['id']}")

    assert (await api.json("GET", "admin/reports"))["items"] == []
    assert await api.status("DELETE", f"admin/reports/{report['id']}") == 404
    assert await api.status("GET", "people/fine") == 200


async def test_a_report_needs_a_text_about_somebody_else(api: CommunityApi) -> None:
    api.act_as(await api.add_person("yiheng"))
    await api.add_person("other")

    for username, text in (("yiheng", "Me"), ("other", "  "), ("other", "a" * 501)):
        path = f"people/{username}/report"
        assert await api.status("POST", path, json={"text": text}) == 422


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "admin/reports"),
        ("DELETE", "admin/reports/00000000-0000-4000-8000-000000000000"),
        ("GET", "admin/people/hidden"),
        ("POST", "admin/people/yiheng/hide"),
        ("POST", "admin/people/yiheng/unhide"),
    ],
)
async def test_only_administrators_moderate(
    api: CommunityApi, method: str, path: str
) -> None:
    assert await api.status(method, path) == 403


async def test_moderating_somebody_unknown_is_not_found(api: CommunityApi) -> None:
    api.act_as(UserId.new(), is_admin=True)
    for action in ("hide", "unhide"):
        assert await api.status("POST", f"admin/people/nobody/{action}") == 404
        assert await api.status("POST", f"admin/people/x/{action}") == 404
