import json
import time
from collections.abc import Awaitable, Mapping
from datetime import UTC, datetime
from typing import Any

import structlog
from stripe import (
    InvalidRequestError,
    SignatureVerificationError,
    StripeClient,
    StripeError,
    WebhookSignature,
)

from src.modules.premium.application.contracts import PaymentMessage
from src.modules.premium.application.exceptions import (
    InvalidPaymentMessageError,
    PaymentsUnavailableError,
)
from src.modules.premium.domain import Plan, PlanPrice, Subscription

logger = structlog.get_logger("premium.stripe")

# Stripe refuses older messages in its own library, too. It keeps someone who has
# recorded a message from sending it again later.
MESSAGE_MAX_AGE_SECONDS = 300
PRICES_KEPT_FOR_SECONDS = 3600

# With all others, nothing is paid for: the first payment failed, or Stripe has
# given up on a later one.
_GIVING_PREMIUM = {"active", "trialing", "past_due"}


class StripePayments:
    """Stripe Checkout and Stripe's customer portal.

    Cards are entered only on the pages of Stripe. Stripe gets no data about the
    user from here: it asks for an email address itself, to send the receipts.
    """

    def __init__(
        self,
        client: StripeClient,
        *,
        message_secret: str,
        price_ids: Mapping[Plan, str],
        frontend_url: str,
    ) -> None:
        self._client = client
        self._message_secret = message_secret
        self._price_ids = price_ids
        self._frontend_url = frontend_url
        self._prices: list[PlanPrice] = []
        self._prices_expire_at = 0.0

    async def list_prices(self) -> list[PlanPrice]:
        # Everyone who looks at the plans asks for them, and they hardly change.
        if time.monotonic() >= self._prices_expire_at:
            self._prices = [
                await self._read_price(plan, id_)
                for plan, id_ in self._price_ids.items()
            ]
            self._prices_expire_at = time.monotonic() + PRICES_KEPT_FOR_SECONDS
        return self._prices

    async def create_customer(self) -> str:
        customer = await _answer(self._client.v1.customers.create_async())
        return customer.id

    async def delete_customer(self, customer_id: str) -> None:
        try:
            await _answer(self._client.v1.customers.delete_async(customer_id))
        except _NotFoundError:
            # It was deleted at Stripe already.
            pass

    async def find_subscription(self, customer_id: str) -> Subscription | None:
        found = await _answer(
            self._client.v1.subscriptions.list_async(
                {"customer": customer_id, "limit": 100}
            )
        )
        running = [
            _subscription(item) for item in found.data if item.status in _GIVING_PREMIUM
        ]
        return max(running, key=lambda item: item.period_ends_at, default=None)

    async def start_checkout(self, customer_id: str, plan: Plan) -> str:
        page = f"{self._frontend_url}/premium/checkout"
        session = await _answer(
            self._client.v1.checkout.sessions.create_async(
                {
                    "mode": "subscription",
                    "customer": customer_id,
                    "line_items": [{"price": self._price_ids[plan], "quantity": 1}],
                    "success_url": f"{page}?paid=1",
                    "cancel_url": page,
                }
            )
        )
        if session.url is None:
            raise PaymentsUnavailableError()
        return session.url

    async def open_portal(self, customer_id: str) -> str:
        session = await _answer(
            self._client.v1.billing_portal.sessions.create_async(
                {"customer": customer_id, "return_url": f"{self._frontend_url}/account"}
            )
        )
        return session.url

    def read_message(self, body: bytes, signature: str) -> PaymentMessage | None:
        try:
            WebhookSignature.verify_header(
                body, signature, self._message_secret, MESSAGE_MAX_AGE_SECONDS
            )
        except SignatureVerificationError, UnicodeDecodeError:
            raise InvalidPaymentMessageError() from None

        message: dict[str, Any] = json.loads(body)
        subject = message["data"]["object"]
        if message["type"] == "customer.deleted":
            return PaymentMessage(subject["id"], is_customer_deleted=True)
        if message["type"].startswith("customer.subscription."):
            return PaymentMessage(subject["customer"])
        return None

    async def _read_price(self, plan: Plan, price_id: str) -> PlanPrice:
        price = await _answer(self._client.v1.prices.retrieve_async(price_id))
        if price.unit_amount is None:
            # Such as a price that depends on the quantity.
            logger.error("stripe_price_not_usable", plan=plan.value)
            raise PaymentsUnavailableError()
        return PlanPrice(
            plan=plan, amount=price.unit_amount, currency=price.currency.upper()
        )


class _NotFoundError(PaymentsUnavailableError):
    """Stripe does not have what was asked for."""


async def _answer[T](request: Awaitable[T]) -> T:
    try:
        return await request
    except StripeError as error:
        # Without the message, which can contain what a user has entered.
        logger.error(
            "stripe_request_failed",
            error_type=type(error).__name__,
            code=error.code,
            request_id=error.request_id,
        )
        if isinstance(error, InvalidRequestError) and error.code == "resource_missing":
            raise _NotFoundError() from None
        raise PaymentsUnavailableError() from None


def _subscription(item: Any) -> Subscription:
    # "items" is also a method of the objects of the library.
    paid = item["items"].data[0]
    # A subscription can also be ended on a day of its own. Until the period with
    # this day, it is paid for again like any other.
    ends_at = min(item.cancel_at or paid.current_period_end, paid.current_period_end)
    return Subscription(
        plan=Plan.YEARLY if paid.price.recurring.interval == "year" else Plan.MONTHLY,
        started_at=datetime.fromtimestamp(item.start_date, UTC),
        period_ends_at=datetime.fromtimestamp(ends_at, UTC),
        is_cancelled=item.cancel_at_period_end or item.cancel_at == ends_at,
        is_past_due=item.status == "past_due",
    )
