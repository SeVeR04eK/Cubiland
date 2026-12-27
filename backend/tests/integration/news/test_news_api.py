"""The news against PostgreSQL, as administrators and readers see them."""

from collections.abc import AsyncIterator
from typing import Any
from uuid import uuid4

import pytest

from src.main import api_app
from src.modules.identity.presentation.dependencies import get_current_user
from src.shared.domain import UserId
from tests.integration.community.community_api import (
    CommunityApi,
    Sessions,
    community_api,
)

pytestmark = pytest.mark.anyio

ARTICLE = {
    "title": "A new world record",
    "text": "It took 2.76 seconds.\n\nThe one before took longer.",
    "source": {"name": "World Cube Association", "url": "https://example.com/records"},
}


@pytest.fixture
async def api(isolated_session_factory: Sessions) -> AsyncIterator[CommunityApi]:
    async with community_api(isolated_session_factory) as client:
        client.act_as(UserId.new(), is_admin=True)
        yield client


async def _publish(api: CommunityApi, **changes: Any) -> Any:
    draft = await api.json("POST", "admin/news", json=ARTICLE | changes)
    return await api.json("POST", f"admin/news/{draft['id']}/publish")


async def test_readers_see_an_article_once_it_is_published(api: CommunityApi) -> None:
    draft = await api.json("POST", "admin/news", json=ARTICLE)
    assert (draft["is_published"], draft["slug"]) == (False, None)
    assert (await api.json("GET", "news"))["items"] == []

    published = await api.json("POST", f"admin/news/{draft['id']}/publish")

    # Readers need no account.
    api_app.dependency_overrides.pop(get_current_user)
    expected = {
        "slug": "a-new-world-record",
        **ARTICLE,
        "published_at": published["published_at"],
    }
    assert await api.json("GET", "news") == {
        "items": [expected],
        "pagination": {"limit": 10, "offset": 0, "total": 1},
    }
    assert await api.json("GET", "news/a-new-world-record") == expected


async def test_the_newest_article_comes_first(api: CommunityApi) -> None:
    for title in ("First", "Second", "Third"):
        await _publish(api, title=title)

    page = await api.json("GET", "news", params={"limit": 2})
    rest = await api.json("GET", "news", params={"limit": 2, "offset": 2})

    assert [item["title"] for item in page["items"]] == ["Third", "Second"]
    assert [item["title"] for item in rest["items"]] == ["First"]
    assert rest["pagination"] == {"limit": 2, "offset": 2, "total": 3}


async def test_a_change_keeps_the_address(api: CommunityApi) -> None:
    article = await _publish(api)

    changed = await api.json(
        "PUT",
        f"admin/news/{article['id']}",
        json={
            "title": "Another title",
            "text": "Corrected.",
            "source": None,
            "based_on": article["updated_at"],
        },
    )

    assert (changed["title"], changed["source"]) == ("Another title", None)
    assert (await api.json("GET", "news/a-new-world-record"))["text"] == "Corrected."


async def test_nobody_overwrites_a_newer_text(api: CommunityApi) -> None:
    article = await _publish(api)
    path = f"admin/news/{article['id']}"
    body = ARTICLE | {"text": "Newer.", "based_on": article["updated_at"]}
    await api.json("PUT", path, json=body)

    assert await api.status("PUT", path, json=body | {"text": "Older."}) == 409
    assert (await api.json("GET", path))["text"] == "Newer."


async def test_two_articles_with_one_title_get_two_addresses(api: CommunityApi) -> None:
    first = await _publish(api)
    second = await _publish(api)

    assert first["slug"] == "a-new-world-record"
    assert second["slug"] == f"a-new-world-record-{second['id'][:8]}"


async def test_a_withdrawn_article_comes_back_where_it_was(api: CommunityApi) -> None:
    article = await _publish(api)
    path = f"admin/news/{article['id']}"
    assert await api.status("DELETE", path) == 409

    withdrawn = await api.json("POST", f"{path}/unpublish")

    assert withdrawn["is_published"] is False
    assert await api.status("GET", f"news/{article['slug']}") == 404
    again = await api.json("POST", f"{path}/publish")
    assert again["slug"] == article["slug"]
    assert again["published_at"] == article["published_at"]


async def test_a_draft_can_be_deleted(api: CommunityApi) -> None:
    draft = await api.json("POST", "admin/news", json=ARTICLE)

    await api.json("DELETE", f"admin/news/{draft['id']}")

    assert (await api.json("GET", "admin/news"))["items"] == []
    assert await api.status("GET", f"admin/news/{draft['id']}") == 404


async def test_administrators_see_the_drafts_first(api: CommunityApi) -> None:
    await _publish(api, title="Old")
    await _publish(api, title="New")
    await api.json("POST", "admin/news", json=ARTICLE | {"title": "Draft"})

    items = (await api.json("GET", "admin/news"))["items"]

    assert [item["title"] for item in items] == ["Draft", "New", "Old"]


@pytest.mark.parametrize("slug", ["nothing", "A-New", "a%00b", "x" * 200, "%F0%9F"])
async def test_an_unknown_address_is_not_found(api: CommunityApi, slug: str) -> None:
    assert await api.status("GET", f"news/{slug}") == 404


async def test_changing_an_unknown_article_is_not_found(api: CommunityApi) -> None:
    path = f"admin/news/{uuid4()}"
    body = ARTICLE | {"based_on": "2026-12-26T12:00:00Z"}

    assert await api.status("PUT", path, json=body) == 404
    assert await api.status("DELETE", path) == 404
    for action in ("publish", "unpublish"):
        assert await api.status("POST", f"{path}/{action}") == 404


@pytest.mark.parametrize(
    "changes",
    [
        {"title": " "},
        {"title": "x" * 121},
        {"text": ""},
        {"text": "a\x00b"},
        {"source": {"name": "Example", "url": "javascript:alert(1)"}},
        {"source": {"name": "Example", "url": "https://[broken"}},
        {"source": {"name": "", "url": "https://example.com"}},
        {"author": "me"},
    ],
)
async def test_an_article_that_cannot_be_shown_is_refused(
    api: CommunityApi, changes: dict[str, Any]
) -> None:
    assert await api.status("POST", "admin/news", json=ARTICLE | changes) == 422
