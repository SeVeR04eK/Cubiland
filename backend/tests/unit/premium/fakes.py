from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from itertools import count

from src.modules.premium.application.contracts import PaymentMessage
from src.modules.premium.application.exceptions import (
    InvalidPaymentMessageError,
    PaymentsUnavailableError,
)
from src.modules.premium.domain import (
    Plan,
    PlanPrice,
    PremiumAccount,
    Subscription,
)
from src.shared.domain import UserId

NOW = datetime(2026, 12, 26, 12, tzinfo=UTC)


def subscription(**changes: object) -> Subscription:
    base = Subscription(
        plan=Plan.MONTHLY,
        started_at=NOW - timedelta(days=10),
        period_ends_at=NOW + timedelta(days=20),
        is_cancelled=False,
        is_past_due=False,
    )
    return replace(base, **changes)  # type: ignore[arg-type]


class FakePayments:
    """A payment service whose customers are in ``subscriptions``."""

    def __init__(self) -> None:
        self.subscriptions: dict[str, Subscription | None] = {}
        self.is_down = False
        self._numbers = count(1)

    async def list_prices(self) -> list[PlanPrice]:
        self._answer()
        return [
            PlanPrice(plan=Plan.MONTHLY, amount=499, currency="EUR"),
            PlanPrice(plan=Plan.YEARLY, amount=4990, currency="EUR"),
        ]

    async def create_customer(self) -> str:
        self._answer()
        customer_id = f"cus_{next(self._numbers)}"
        self.subscriptions[customer_id] = None
        return customer_id

    async def delete_customer(self, customer_id: str) -> None:
        self._answer()
        self.subscriptions.pop(customer_id, None)

    async def find_subscription(self, customer_id: str) -> Subscription | None:
        self._answer()
        return self.subscriptions.get(customer_id)

    async def start_checkout(self, customer_id: str, plan: Plan) -> str:
        self._answer()
        return f"https://pay.example/{customer_id}/{plan.lower()}"

    async def open_portal(self, customer_id: str) -> str:
        self._answer()
        return f"https://pay.example/{customer_id}"

    def read_message(self, body: bytes, signature: str) -> PaymentMessage | None:
        """The body is the customer, with "-" before one that was deleted."""
        if signature != "signed":
            raise InvalidPaymentMessageError()
        text = body.decode()
        if not text:
            return None
        return PaymentMessage(text.removeprefix("-"), text.startswith("-"))

    def _answer(self) -> None:
        if self.is_down:
            raise PaymentsUnavailableError()


class InMemoryPremium:
    """The unit of work and its repository."""

    def __init__(self) -> None:
        self.accounts = self
        self.stored: dict[UserId, PremiumAccount] = {}

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[InMemoryPremium]:
        yield self

    async def get(self, user_id: UserId) -> PremiumAccount | None:
        return self.stored.get(user_id)

    async def get_by_customer_for_update(
        self, customer_id: str
    ) -> PremiumAccount | None:
        return next(
            (item for item in self.stored.values() if item.customer_id == customer_id),
            None,
        )

    async def get_or_add(self, account: PremiumAccount) -> PremiumAccount:
        return self.stored.setdefault(account.user_id, account)

    async def update(self, account: PremiumAccount) -> None:
        self.stored[account.user_id] = account

    async def delete_customer(self, customer_id: str) -> None:
        self.stored = {
            user_id: account
            for user_id, account in self.stored.items()
            if account.customer_id != customer_id
        }
