"""The chat against PostgreSQL."""

from collections.abc import AsyncIterator
from datetime import timedelta
from typing import Any
from uuid import uuid4

import pytest

from src.composition.community import build_chat_service
from src.core.config import settings
from src.main import api_app
from src.modules.community.infrastructure.models import MessageModel
from src.modules.identity.presentation.dependencies import get_current_user
from src.shared.domain import UserId
from tests.integration.community.community_api import (
    NOW,
    CommunityApi,
    Sessions,
    community_api,
)

pytestmark = pytest.mark.anyio

ROOM = "chat/rooms/GENERAL/messages"


@pytest.fixture
async def api(
    isolated_session_factory: Sessions, monkeypatch: pytest.MonkeyPatch
) -> AsyncIterator[CommunityApi]:
    monkeypatch.setattr(settings, "chat_enabled", True)
    async with community_api(isolated_session_factory) as client:
        yield client


async def _write(api: CommunityApi, author: UserId, text: str) -> Any:
    api.act_as(author)
    return await api.json("POST", ROOM, json={"text": text})


async def _texts(api: CommunityApi, **params: int) -> list[str]:
    page = await api.json("GET", ROOM, params=params)
    return [item["text"] for item in page["items"]]


async def test_users_read_what_others_write(api: CommunityApi) -> None:
    marta = await api.add_person("marta")
    jonas = await api.add_person("jonas")
    await _write(api, marta, "Which cube do you use?")
    answer = await _write(api, jonas, " An old one.\n\n\n\nAnd you? ")

    api.act_as(marta)
    page = await api.json("GET", ROOM)

    assert page["items"][0] == answer
    assert answer["text"] == "An old one.\n\nAnd you?"
    assert answer["person"] == {
        "username": "jonas",
        "display_name": "Jonas",
        "avatar_media_id": None,
    }
    assert page["pagination"] == {"limit": 50, "offset": 0, "total": 2}
    assert await _texts(api, limit=1, offset=1) == ["Which cube do you use?"]
    assert (await api.json("GET", "chat/rooms/QUESTIONS/messages"))["items"] == []


@pytest.mark.parametrize("profile", [{"is_public": False}, {"hidden_at": NOW}])
async def test_nobody_writes_whom_others_do_not_see(
    api: CommunityApi, profile: dict[str, Any]
) -> None:
    api.act_as(await api.add_person("marta", **profile))

    assert await api.status("POST", ROOM, json={"text": "Hello"}) == 403
    assert await api.status("GET", ROOM) == 200


async def test_a_hidden_profile_takes_its_messages_along(api: CommunityApi) -> None:
    marta = await api.add_person("marta")
    message = await _write(api, marta, "Hello")

    api.act_as(await api.add_person("jonas"), is_admin=True)
    await api.json("POST", "admin/people/marta/hide")

    page = await api.json("GET", ROOM)
    assert (page["items"], page["pagination"]["total"]) == ([], 0)
    report = {"text": "Insults"}
    path = f"chat/messages/{message['id']}/report"
    assert await api.status("POST", path, json=report) == 404


async def test_only_the_author_deletes_a_message(api: CommunityApi) -> None:
    marta = await api.add_person("marta")
    message = await _write(api, marta, "Hello")
    path = f"chat/messages/{message['id']}"

    api.act_as(await api.add_person("jonas"))
    assert await api.status("DELETE", path) == 404

    api.act_as(marta)
    await api.json("DELETE", path)
    assert await _texts(api) == []
    assert await api.status("DELETE", path) == 404


async def test_a_report_outlives_the_message(api: CommunityApi) -> None:
    marta = await api.add_person("marta")
    first = await _write(api, marta, "An insult")
    second = await _write(api, marta, "Another insult")
    jonas = await api.add_person("jonas")
    api.act_as(jonas, is_admin=True)
    for message in (first, second):
        path = f"chat/messages/{message['id']}/report"
        await api.json("POST", path, json={"text": "Insults"})
    # In place of the first report about the same message.
    await api.json("POST", path, json={"text": "Insults me"})
    await api.json("POST", "people/marta/report", json={"text": "The picture"})

    api.act_as(marta)
    await api.json("DELETE", f"chat/messages/{first['id']}")

    api.act_as(jonas, is_admin=True)
    reports = (await api.json("GET", "admin/reports"))["items"]
    assert [(item["text"], item["message"]) for item in reports] == [
        ("Insults", {"id": first["id"], "text": "An insult"}),
        ("Insults me", {"id": second["id"], "text": "Another insult"}),
        ("The picture", None),
    ]


async def test_administrators_delete_a_message(api: CommunityApi) -> None:
    message = await _write(api, await api.add_person("marta"), "An insult")
    path = f"admin/messages/{message['id']}"
    jonas = await api.add_person("jonas")
    api.act_as(jonas)
    await api.json(
        "POST", f"chat/messages/{message['id']}/report", json={"text": "Insults"}
    )
    assert await api.status("DELETE", path) == 403

    api.act_as(jonas, is_admin=True)
    await api.json("DELETE", path)

    assert await _texts(api) == []
    assert (await api.json("GET", "admin/reports"))["items"] == []
    # Its author can have been faster.
    assert await api.status("DELETE", path) == 204


async def test_nobody_reports_their_own_message(api: CommunityApi) -> None:
    message = await _write(api, await api.add_person("marta"), "Hello")
    path = f"chat/messages/{message['id']}/report"

    assert await api.status("POST", path, json={"text": "Mine"}) == 422


@pytest.mark.parametrize("text", ["", " ", "x" * 501, "a\x00b"])
async def test_a_message_without_a_proper_text_is_refused(
    api: CommunityApi, text: str
) -> None:
    api.act_as(await api.add_person("marta"))

    assert await api.status("POST", ROOM, json={"text": text}) == 422


async def test_old_messages_are_deleted(
    api: CommunityApi, isolated_session_factory: Sessions
) -> None:
    marta = await api.add_person("marta")
    await _write(api, marta, "New")
    await api.store(
        MessageModel(
            id=uuid4(),
            room="GENERAL",
            author_id=marta.value,
            text="Old",
            created_at=NOW - timedelta(days=400),
        )
    )
    async with isolated_session_factory() as session:
        assert await build_chat_service(session).delete_old() == 1

    assert await _texts(api) == ["New"]


async def test_there_is_no_chat_until_it_is_switched_on(
    api: CommunityApi, monkeypatch: pytest.MonkeyPatch
) -> None:
    api.act_as(await api.add_person("marta"))
    assert await api.json("GET", "features") == {"chat": True}

    monkeypatch.setattr(settings, "chat_enabled", False)

    assert await api.json("GET", "features") == {"chat": False}
    assert await api.status("GET", ROOM) == 404
    assert await api.status("POST", ROOM, json={"text": "Hello"}) == 404


async def test_the_chat_needs_an_account(api: CommunityApi) -> None:
    api_app.dependency_overrides.pop(get_current_user)

    assert await api.status("GET", ROOM) == 401
