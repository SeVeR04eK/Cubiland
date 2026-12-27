"""The reminders of lessons, from the settings of a user to the email."""

from collections.abc import AsyncIterator
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest
from sqlalchemy import select, update

from src.composition import reminders as wiring
from src.composition.reminders import build_reminder_sender
from src.core.config import settings
from src.main import api_app
from src.modules.content_management.application.course_content import AuthoredLesson
from src.modules.identity.infrastructure.email_outbox_repository import (
    SqlAlchemyEmailOutboxRepository,
)
from src.modules.identity.infrastructure.models import EmailOutboxModel, UserModel
from src.modules.identity.presentation.dependencies import get_current_user
from src.modules.learning.infrastructure.models import UserLessonProgressModel
from src.modules.reminders.application.reminder_sender import MAX_DELAY
from src.modules.reminders.infrastructure.models import LessonReminderModel
from src.shared.domain import UserId
from tests.integration.community.community_api import (
    CommunityApi,
    Sessions,
    community_api,
)
from tests.integration.learning.test_course_content import import_courses
from tests.unit.content_management.builders import course, lesson, section

pytestmark = pytest.mark.anyio

PATH = "learning/reminder"
# A Monday.
MONDAY = datetime(2026, 12, 28, 18, tzinfo=UTC)
SETTINGS = {"weekdays": [1, 4], "time": "18:00", "time_zone": "UTC"}


@dataclass
class FixedClock:
    at: datetime

    def now(self) -> datetime:
        return self.at


@pytest.fixture
async def api(isolated_session_factory: Sessions) -> AsyncIterator[CommunityApi]:
    async with community_api(isolated_session_factory) as client:
        client.act_as(await _add_learner(client, "marta"))
        yield client


async def _add_learner(api: CommunityApi, name: str) -> UserId:
    user_id = await api.add_person(name)
    async with api.sessions.begin() as session:
        await session.execute(
            update(UserModel)
            .where(UserModel.id == user_id.value)
            .values(is_verified=True)
        )
    return user_id


async def _turn_on(api: CommunityApi, next_at: datetime = MONDAY) -> UUID:
    """Turn the reminders on, with the next one at this time; return its code."""
    await api.json("PUT", PATH, json=SETTINGS)
    assert api.user is not None
    async with api.sessions.begin() as session:
        code = await session.scalar(
            update(LessonReminderModel)
            .where(LessonReminderModel.user_id == api.user.id.value)
            .values(next_at=next_at)
            .returning(LessonReminderModel.id)
        )
    assert code is not None
    return code


async def _send(api: CommunityApi, at: datetime = MONDAY) -> int:
    async with api.sessions() as session:
        return await build_reminder_sender(session, FixedClock(at)).send_due()


async def _emails(api: CommunityApi) -> list[tuple[str, str, str | None]]:
    """Take the emails out of the outbox, with their recipient's id."""
    async with api.sessions.begin() as session:
        outbox = SqlAlchemyEmailOutboxRepository(session)
        emails = []
        now = datetime.now(UTC) + timedelta(minutes=1)
        for message_id in await outbox.list_pending_ids(100, at=now):
            message = await outbox.claim(
                message_id, at=now, lease=timedelta(minutes=1), lease_token=uuid4()
            )
            assert message is not None
            emails.append((message.subject, message.body, message.unsubscribe_url))
        return emails


async def _next_at(api: CommunityApi) -> datetime | None:
    async with api.sessions() as session:
        return await session.scalar(select(LessonReminderModel.next_at))


async def _complete(api: CommunityApi, item: AuthoredLesson, at: datetime) -> None:
    assert api.user is not None
    await api.store(
        UserLessonProgressModel(
            id=uuid4(),
            user_id=api.user.id.value,
            lesson_id=item.id,
            status="COMPLETED",
            completed_at=at,
            created_at=at,
            updated_at=at,
        )
    )


async def test_users_decide_when_they_are_reminded(api: CommunityApi) -> None:
    assert await api.json("GET", PATH) == {"reminder": None}

    assert await api.json("PUT", PATH, json=SETTINGS) == {"reminder": SETTINGS}
    changed = {"weekdays": [7], "time": "07:45", "time_zone": "Europe/London"}
    assert await api.json("PUT", PATH, json=changed) == {"reminder": changed}
    assert await api.json("GET", PATH) == {"reminder": changed}

    # Repeating it does no harm.
    for _ in range(2):
        await api.json("DELETE", PATH)
    assert await api.json("GET", PATH) == {"reminder": None}


@pytest.mark.parametrize(
    "wrong",
    [
        {"weekdays": []},
        {"weekdays": [0]},
        {"weekdays": [8]},
        {"time": "18:00:30"},
        {"time": "18:00Z"},
        {"time": "25:00"},
        {"time_zone": "Mars/Olympus"},
        {"channel": "sms"},
    ],
)
async def test_wrong_settings_are_refused(
    api: CommunityApi, wrong: dict[str, object]
) -> None:
    assert await api.status("PUT", PATH, json=SETTINGS | wrong) == 422


async def test_visitors_have_no_reminders(api: CommunityApi) -> None:
    api_app.dependency_overrides.pop(get_current_user)
    for method in ("GET", "PUT", "DELETE"):
        assert await api.status(method, PATH, json=SETTINGS) == 401


async def test_the_email_names_the_lesson_whose_turn_it_is(api: CommunityApi) -> None:
    first, second = lesson("Notation"), lesson("White cross")
    await import_courses(api.sessions, course(section(first, second)))
    await _complete(api, first, MONDAY - timedelta(days=2))
    code = await _turn_on(api)

    assert await _send(api, MONDAY - timedelta(minutes=1)) == 0
    assert await _send(api) == 1
    # Once, also if the task runs again.
    assert await _send(api) == 0

    [(subject, body, unsubscribe_url)] = await _emails(api)
    assert subject == "Your next lesson: White cross"
    assert "Hi Marta," in body
    assert "lesson 2 of 2 in Beginner 3×3×3" in body
    assert f"/lessons/{second.id}\n" in body
    assert unsubscribe_url is not None and unsubscribe_url.endswith(f"?code={code}")
    # On Thursday.
    assert await _next_at(api) == MONDAY + timedelta(days=3)


async def test_no_email_comes_when_it_is_not_needed(api: CommunityApi) -> None:
    first, second = lesson("Notation"), lesson("White cross")
    await import_courses(api.sessions, course(section(first, second)))
    await _turn_on(api)

    await _complete(api, first, MONDAY - timedelta(hours=3))
    assert await _send(api) == 0
    # They were on the site today, so the next one is on Thursday.
    assert await _next_at(api) == MONDAY + timedelta(days=3)

    await _complete(api, second, MONDAY - timedelta(hours=2))
    assert await _send(api, MONDAY + timedelta(days=3)) == 0
    assert await _emails(api) == []


async def test_a_new_user_is_led_to_the_courses(api: CommunityApi) -> None:
    await import_courses(api.sessions, course(section(lesson())))
    await _turn_on(api)

    assert await _send(api) == 1
    [(subject, _, _)] = await _emails(api)
    assert subject == "Time for a lesson"


async def test_lessons_of_premium_are_not_suggested_without_it(
    api: CommunityApi, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "premium_enabled", True)
    free = lesson("Notation")
    await import_courses(
        api.sessions,
        course(section(free)),
        course(
            section(lesson("COLL")), title="Full CFOP", position=2, needs_premium=True
        ),
    )
    await _complete(api, free, MONDAY - timedelta(days=2))
    await _turn_on(api)

    assert await _send(api) == 0

    monkeypatch.setattr(settings, "premium_enabled", False)
    assert await _send(api, MONDAY + timedelta(days=3)) == 1
    [(subject, _, _)] = await _emails(api)
    assert subject == "Your next lesson: COLL"


async def test_reminders_stop_when_nobody_comes_back(api: CommunityApi) -> None:
    first, second = lesson("Notation"), lesson("White cross")
    await import_courses(api.sessions, course(section(first, second)))
    await _turn_on(api)

    at = MONDAY
    for _ in range(4):
        assert await _send(api, at) == 1
        next_at = await _next_at(api)
        assert next_at is not None
        at = next_at
    # A lesson after the fourth email begins the count anew.
    await _complete(api, first, at - timedelta(days=1))
    for _ in range(5):
        assert await _next_at(api) == at
        assert await _send(api, at) == 1
        at = await _next_at(api) or at

    assert await api.json("GET", PATH) == {"reminder": None}
    emails = await _emails(api)
    assert len(emails) == 9
    assert ["last reminder" in body for _, body, _ in emails].count(True) == 1


async def test_an_email_that_is_much_too_late_is_left_out(api: CommunityApi) -> None:
    await import_courses(api.sessions, course(section(lesson())))
    await _turn_on(api)

    assert await _send(api, MONDAY + MAX_DELAY + timedelta(minutes=1)) == 0
    assert await _emails(api) == []
    assert await _next_at(api) == MONDAY + timedelta(days=3)


async def test_only_confirmed_addresses_get_emails(api: CommunityApi) -> None:
    await import_courses(api.sessions, course(section(lesson())))
    api.act_as(await api.add_person("unconfirmed"))
    await _turn_on(api)

    assert await _send(api) == 0


async def test_one_failure_does_not_hold_up_the_others(
    api: CommunityApi, monkeypatch: pytest.MonkeyPatch
) -> None:
    await import_courses(api.sessions, course(section(lesson())))
    await _turn_on(api, MONDAY - timedelta(minutes=5))
    assert api.user is not None
    broken = api.user.id
    api.act_as(await _add_learner(api, "yiheng"))
    await _turn_on(api)

    find = wiring.StoredLearners.find

    async def fail_for_one(self: wiring.StoredLearners, user_id: UserId) -> object:
        if user_id == broken:
            raise RuntimeError("The connection is gone.")
        return await find(self, user_id)

    with monkeypatch.context() as patch:
        patch.setattr(wiring.StoredLearners, "find", fail_for_one)
        assert await _send(api) == 1

    # Nothing of the failed one was stored, so it is still due.
    assert await _send(api) == 1


async def test_the_link_in_an_email_stops_the_reminders(api: CommunityApi) -> None:
    code = await _turn_on(api)
    # A change later does not make the link useless.
    await api.json("PUT", PATH, json=SETTINGS | {"time": "09:00"})
    api_app.dependency_overrides.pop(get_current_user)

    # As a mail program sends it.
    stopped = await api.request(
        "POST",
        f"{PATH}/stop",
        params={"code": str(code)},
        data={"List-Unsubscribe": "One-Click"},
    )

    assert stopped.status_code == 204
    assert await _next_at(api) is None
    assert await api.status("POST", f"{PATH}/stop", params={"code": str(code)}) == 404


async def test_the_outbox_keeps_nothing_of_an_account_that_is_gone(
    api: CommunityApi,
) -> None:
    await import_courses(api.sessions, course(section(lesson())))
    await _turn_on(api)
    assert await _send(api) == 1

    assert api.user is not None
    async with api.sessions.begin() as session:
        user = await session.get(UserModel, api.user.id.value)
        await session.delete(user)

    assert await _next_at(api) is None
    async with api.sessions() as session:
        assert await session.scalar(select(EmailOutboxModel.id)) is None
