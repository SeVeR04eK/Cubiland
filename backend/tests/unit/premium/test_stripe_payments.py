"""The adapter with a stand-in for the network, in the form of Stripe's answers."""

import hashlib
import hmac
import json
import time
from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any
from urllib.parse import parse_qs, urlsplit

import pytest
from stripe import HTTPClient, StripeClient

from src.modules.premium.application.contracts import PaymentMessage
from src.modules.premium.application.exceptions import (
    InvalidPaymentMessageError,
    PaymentsUnavailableError,
)
from src.modules.premium.domain import Plan, PlanPrice, Subscription
from src.modules.premium.infrastructure.stripe_payments import StripePayments

pytestmark = pytest.mark.anyio

SECRET = "whsec_test"
START = 1_766_750_400
END = START + 30 * 86_400


class FakeStripe(HTTPClient):
    """Answers with what ``answers`` has for the method and the path."""

    name = "fake"

    def __init__(self, answers: Mapping[str, Any]) -> None:
        super().__init__()
        self._answers = answers
        self.requests: list[tuple[str, dict[str, list[str]]]] = []

    async def request_async(
        self, method: str, url: str, headers: Any, post_data: Any = None
    ) -> tuple[bytes, int, Mapping[str, str]]:
        address = urlsplit(url)
        request = f"{method.upper()} {address.path}"
        self.requests.append((request, parse_qs(post_data or address.query)))
        answer = self._answers[request]
        if isinstance(answer, Exception):
            raise answer
        status = 404 if "error" in answer else 200
        return json.dumps(answer).encode(), status, {"request-id": "req_1"}


def _payments(**answers: Any) -> tuple[StripePayments, FakeStripe]:
    network = FakeStripe({_route(name): answer for name, answer in answers.items()})
    client = StripeClient("sk_test_1", http_client=network, max_network_retries=0)
    payments = StripePayments(
        client,
        message_secret=SECRET,
        price_ids={Plan.MONTHLY: "price_m", Plan.YEARLY: "price_y"},
        frontend_url="https://cubiland.example",
    )
    return payments, network


def _route(name: str) -> str:
    method, _, path = name.partition("_")
    return f"{method.upper()} /v1/{path.replace('__', '/')}"


def _subscription(status: str = "active", **changes: Any) -> dict[str, Any]:
    return {
        "id": "sub_1",
        "object": "subscription",
        "status": status,
        "start_date": START,
        "cancel_at": None,
        "cancel_at_period_end": False,
        "items": {
            "object": "list",
            "data": [
                {
                    "object": "subscription_item",
                    "current_period_end": END,
                    "price": {"object": "price", "recurring": {"interval": "month"}},
                }
            ],
        },
    } | changes


def _list(*items: dict[str, Any]) -> dict[str, Any]:
    return {"object": "list", "data": list(items), "has_more": False}


async def test_running_subscription_is_found() -> None:
    payments, network = _payments(get_subscriptions=_list(_subscription()))

    assert await payments.find_subscription("cus_1") == Subscription(
        plan=Plan.MONTHLY,
        started_at=datetime.fromtimestamp(START, UTC),
        period_ends_at=datetime.fromtimestamp(END, UTC),
        is_cancelled=False,
        is_past_due=False,
    )
    assert network.requests[0][1]["customer"] == ["cus_1"]


@pytest.mark.parametrize("status", ["incomplete", "unpaid", "paused"])
async def test_subscription_that_is_not_paid_gives_nothing(status: str) -> None:
    payments, _ = _payments(get_subscriptions=_list(_subscription(status)))

    assert await payments.find_subscription("cus_1") is None


async def test_failed_payment_and_cancellation_are_told() -> None:
    ends = START + 5 * 86_400
    payments, _ = _payments(
        get_subscriptions=_list(_subscription("past_due", cancel_at=ends))
    )

    found = await payments.find_subscription("cus_1")

    assert found is not None
    assert (found.is_past_due, found.is_cancelled) == (True, True)
    assert found.period_ends_at == datetime.fromtimestamp(ends, UTC)


async def test_subscription_that_ends_much_later_is_paid_again_until_then() -> None:
    payments, _ = _payments(
        get_subscriptions=_list(_subscription(cancel_at=END + 90 * 86_400))
    )

    found = await payments.find_subscription("cus_1")

    assert found is not None
    assert not found.is_cancelled
    assert found.period_ends_at == datetime.fromtimestamp(END, UTC)


async def test_checkout_asks_for_the_price_of_the_plan() -> None:
    payments, network = _payments(
        post_checkout__sessions={
            "object": "checkout.session",
            "url": "https://checkout.stripe.com/c/1",
        }
    )

    url = await payments.start_checkout("cus_1", Plan.YEARLY)

    assert url == "https://checkout.stripe.com/c/1"
    sent = network.requests[0][1]
    assert sent["line_items[0][price]"] == ["price_y"]
    assert sent["success_url"] == ["https://cubiland.example/premium/checkout?paid=1"]
    assert sent["customer"] == ["cus_1"]


async def test_prices_are_asked_for_once() -> None:
    price = {"object": "price", "currency": "eur"}
    payments, network = _payments(
        get_prices__price_m=price | {"unit_amount": 499},
        get_prices__price_y=price | {"unit_amount": 4990},
    )

    expected = [
        PlanPrice(plan=Plan.MONTHLY, amount=499, currency="EUR"),
        PlanPrice(plan=Plan.YEARLY, amount=4990, currency="EUR"),
    ]
    assert await payments.list_prices() == expected
    assert await payments.list_prices() == expected
    assert len(network.requests) == 2


async def test_customer_that_is_already_deleted_is_no_problem() -> None:
    missing = {"error": {"type": "invalid_request_error", "code": "resource_missing"}}
    payments, _ = _payments(
        delete_customers__cus_1=missing, get_prices__price_m=missing
    )

    await payments.delete_customer("cus_1")
    with pytest.raises(PaymentsUnavailableError):
        await payments.list_prices()


def _message(type_: str, subject: dict[str, str], *, sent_at: float) -> Any:
    body = json.dumps({"type": type_, "data": {"object": subject}}).encode()
    signed = f"{int(sent_at)}.".encode() + body
    signature = hmac.new(SECRET.encode(), signed, hashlib.sha256).hexdigest()
    return body, f"t={int(sent_at)},v1={signature}"


@pytest.mark.parametrize(
    ("type_", "subject", "expected"),
    [
        (
            "customer.subscription.updated",
            {"id": "sub_1", "customer": "cus_1"},
            PaymentMessage("cus_1"),
        ),
        (
            "customer.deleted",
            {"id": "cus_1"},
            PaymentMessage("cus_1", is_customer_deleted=True),
        ),
        ("invoice.paid", {"id": "in_1"}, None),
    ],
)
async def test_signed_message_is_read(
    type_: str, subject: dict[str, str], expected: PaymentMessage | None
) -> None:
    payments, _ = _payments()
    body, signature = _message(type_, subject, sent_at=time.time())

    assert payments.read_message(body, signature) == expected


async def test_other_messages_are_refused() -> None:
    payments, _ = _payments()
    subject = {"id": "sub_1", "customer": "cus_1"}
    now = time.time()
    body, signature = _message("customer.subscription.updated", subject, sent_at=now)
    old = _message("customer.subscription.updated", subject, sent_at=now - 600)

    for message in (
        (body.replace(b"cus_1", b"cus_2"), signature),
        (body, ""),
        (b"\xff", signature),
        old,
    ):
        with pytest.raises(InvalidPaymentMessageError):
            payments.read_message(*message)
