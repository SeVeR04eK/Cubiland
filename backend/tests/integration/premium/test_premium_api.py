"""Premium against PostgreSQL, with a stand-in for the payment service."""

from collections.abc import AsyncIterator
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest

from src.composition import premium_access
from src.core.config import settings
from src.modules.identity.application.exceptions import SubscriptionNotEndedError
from src.modules.learning.domain import LessonContent
from src.modules.learning.domain.lesson_content import MovesBlock
from src.modules.premium.domain import Plan, Subscription
from tests.integration.community.community_api import (
    CommunityApi,
    Sessions,
    community_api,
)
from tests.integration.learning.test_course_content import import_courses
from tests.unit.content_management.builders import course, lesson, section
from tests.unit.premium.fakes import FakePayments, subscription

pytestmark = pytest.mark.anyio

MONTHS = "statistics/months?time_zone=UTC"
LESSON_ROUTES = [
    ("GET", "lessons/{}"),
    ("PUT", "lessons/{}/progress"),
    ("POST", "lessons/{}/complete"),
]
FREE_LESSON = lesson("Notation")


@pytest.fixture
def payments(monkeypatch: pytest.MonkeyPatch) -> FakePayments:
    payments = FakePayments()
    monkeypatch.setattr(premium_access, "payment_service", lambda: payments)
    monkeypatch.setattr(settings, "premium_enabled", True)
    return payments


@pytest.fixture
async def api(isolated_session_factory: Sessions) -> AsyncIterator[CommunityApi]:
    async with community_api(isolated_session_factory) as client:
        client.act_as(await client.add_person("marta"))
        yield client


def _running() -> Subscription:
    now = datetime.now(UTC).replace(microsecond=0)
    return subscription(started_at=now, period_ends_at=now + timedelta(days=30))


async def _pay(
    api: CommunityApi, payments: FakePayments, bought: Subscription
) -> Subscription:
    page = await api.json("POST", "premium/checkout", json={"plan": bought.plan})
    customer_id = page["url"].split("/")[3]
    payments.subscriptions[customer_id] = bought
    await _send_message(api, customer_id)
    return bought


async def _send_message(api: CommunityApi, body: str) -> None:
    await api.json(
        "POST", "webhooks/stripe", content=body, headers={"Stripe-Signature": "signed"}
    )


async def _own(api: CommunityApi) -> dict[str, object] | None:
    return (await api.json("GET", "premium/me"))["subscription"]


async def test_everything_is_open_while_premium_is_off(api: CommunityApi) -> None:
    assert (await api.json("GET", "features"))["premium"] is False
    assert await api.status("GET", "premium/plans") == 404
    assert await api.status("GET", "premium/me") == 404
    assert await api.status("POST", "premium/checkout", json={"plan": "MONTHLY"}) == 404

    assert await api.status("GET", MONTHS) == 200
    week = await api.json("GET", "progression/challenges/me")
    assert [item["is_locked"] for item in week["items"]] == [False] * 3


async def test_paying_opens_what_belongs_to_premium(
    api: CommunityApi, payments: FakePayments
) -> None:
    assert (await api.json("GET", "features"))["premium"] is True
    assert (await api.json("GET", "premium/plans"))["items"] == [
        {"plan": "MONTHLY", "amount": 499, "currency": "EUR"},
        {"plan": "YEARLY", "amount": 4990, "currency": "EUR"},
    ]
    assert await _own(api) is None
    assert await api.status("GET", MONTHS) == 403
    week = await api.json("GET", "progression/challenges/me")
    assert [item["is_locked"] for item in week["items"]] == [False, True, True]

    bought = await _pay(api, payments, replace(_running(), plan=Plan.YEARLY))

    own = await _own(api)
    assert own is not None
    assert datetime.fromisoformat(str(own.pop("period_ends_at"))) == (
        bought.period_ends_at
    )
    assert own == {"plan": "YEARLY", "is_cancelled": False, "is_past_due": False}
    assert await api.status("GET", MONTHS) == 200
    week = await api.json("GET", "progression/challenges/me")
    assert [item["is_locked"] for item in week["items"]] == [False] * 3
    assert await api.json("POST", "premium/portal") == {
        "url": "https://pay.example/cus_1"
    }
    again = await api.request("POST", "premium/checkout", json={"plan": "MONTHLY"})
    assert again.status_code == 409


async def test_premium_belongs_to_the_one_who_paid(
    api: CommunityApi, payments: FakePayments
) -> None:
    await _pay(api, payments, _running())

    api.act_as(await api.add_person("feliks"))

    assert await _own(api) is None
    assert await api.status("GET", MONTHS) == 403
    assert await api.status("POST", "premium/portal") == 404


async def test_lessons_of_premium_open_only_with_premium(
    api: CommunityApi, payments: FakePayments
) -> None:
    first, second = lesson("Dots"), lesson("Lines")
    advanced = course(
        section(first, second), title="Full CFOP", position=2, needs_premium=True
    )
    await import_courses(api.sessions, course(section(FREE_LESSON)), advanced)

    # Everyone sees what is in the course.
    assert (await api.json("GET", f"courses/{advanced.id}"))["needs_premium"] is True
    assert await api.status("GET", f"courses/{advanced.id}/sections") == 200
    marta, api.user = api.user, None
    assert await api.status("GET", f"lessons/{first.id}") == 403
    assert await api.status("GET", f"lessons/{FREE_LESSON.id}") == 200
    api.user = marta
    for method, path in LESSON_ROUTES:
        assert await api.status(method, path.format(first.id)) == 403
        assert await api.status(method, path.format(FREE_LESSON.id)) == 200

    bought = await _pay(api, payments, _running())
    # The order of the lessons still counts.
    assert await api.status("POST", f"lessons/{second.id}/complete") == 409
    for method, path in LESSON_ROUTES:
        assert await api.status(method, path.format(first.id)) == 200

    payments.subscriptions["cus_1"] = replace(
        bought, period_ends_at=datetime.now(UTC) - timedelta(days=5)
    )
    await _send_message(api, "cus_1")
    assert await api.status("GET", f"lessons/{first.id}") == 403
    progress = await api.json("GET", f"courses/{advanced.id}/progress")
    assert progress["completed_lesson_count"] == 1


async def test_videos_belong_to_premium(
    api: CommunityApi, payments: FakePayments
) -> None:
    content = LessonContent(1, "Learn it.", (MovesBlock("R U", "Two moves."),))
    item, without = replace(lesson("Corners"), content=content), lesson("Reading")
    await import_courses(api.sessions, course(section(item, without)))
    path = f"lessons/{item.id}/video"

    # The lesson itself is free.
    assert await api.status("GET", f"lessons/{item.id}") == 200
    assert await api.status("GET", path) == 403
    marta, api.user = api.user, None
    assert await api.status("GET", path) == 403
    api.user = marta

    await _pay(api, payments, _running())
    assert await api.json("GET", path) == {
        "lesson_id": str(item.id),
        "title": "Corners",
        "parts": [
            {
                "title": "Start",
                "scenes": [
                    {"type": "paragraph", "text": "Learn it."},
                    {"type": "moves", "notation": "R U", "description": "Two moves."},
                ],
            }
        ],
    }
    assert await api.status("GET", f"lessons/{without.id}/video") == 404
    assert await api.status("GET", f"lessons/{uuid4()}/video") == 404


async def test_lessons_of_premium_are_open_while_it_is_off(api: CommunityApi) -> None:
    item = lesson("Dots")
    await import_courses(api.sessions, course(section(item), needs_premium=True))

    for method, path in LESSON_ROUTES:
        assert await api.status(method, path.format(item.id)) == 200
    assert await api.status("GET", f"lessons/{item.id}/video") == 404


async def test_ended_and_deleted_customers_lose_premium(
    api: CommunityApi, payments: FakePayments
) -> None:
    bought = await _pay(api, payments, _running())
    payments.subscriptions["cus_1"] = None
    await _send_message(api, "cus_1")
    assert await _own(api) is None

    payments.subscriptions["cus_1"] = bought
    await _send_message(api, "cus_1")
    assert await _own(api) is not None
    await _send_message(api, "-cus_1")
    assert await _own(api) is None
    # They can begin anew.
    await _pay(api, payments, bought)
    assert await _own(api) is not None


async def test_messages_of_others_are_refused(
    api: CommunityApi, payments: FakePayments
) -> None:
    for headers in ({}, {"Stripe-Signature": "forged"}):
        assert (
            await api.status(
                "POST", "webhooks/stripe", content="cus_1", headers=headers
            )
            == 400
        )


async def test_payment_service_that_is_down_is_told(
    api: CommunityApi, payments: FakePayments
) -> None:
    payments.is_down = True

    assert await api.status("GET", "premium/plans") == 503
    assert await api.status("POST", "premium/checkout", json={"plan": "MONTHLY"}) == 503
    # Nothing is stored yet, so nothing has to be asked for.
    assert await _own(api) is None


async def test_account_can_be_deleted_only_without_a_running_subscription(
    api: CommunityApi, payments: FakePayments
) -> None:
    await _pay(api, payments, _running())
    assert api.user is not None
    payments.is_down = True
    async with api.sessions() as session:
        ending = premium_access.PremiumSubscriptions(session)
        with pytest.raises(SubscriptionNotEndedError):
            await ending.end(api.user.id)

        payments.is_down = False
        await ending.end(api.user.id)
    assert payments.subscriptions == {}
