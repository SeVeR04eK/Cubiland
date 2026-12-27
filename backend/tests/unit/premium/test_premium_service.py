from datetime import timedelta

import pytest

from src.modules.premium.application.exceptions import (
    AlreadyPremiumError,
    InvalidPaymentMessageError,
    NoCustomerError,
    PaymentsUnavailableError,
)
from src.modules.premium.application.premium_service import PremiumService
from src.modules.premium.domain import Plan, PremiumAccount, Subscription
from src.shared.domain import UserId
from tests.unit.premium.fakes import NOW, FakePayments, InMemoryPremium, subscription

pytestmark = pytest.mark.anyio

USER = UserId.new()


class SetClock:
    now_is = NOW

    def now(self):
        return self.now_is


class Setup:
    def __init__(self) -> None:
        self.payments = FakePayments()
        self.store = InMemoryPremium()
        self.clock = SetClock()
        self.service = PremiumService(self.store, self.payments, self.clock)

    def add_customer(
        self, stored: Subscription | None, at_payments: Subscription | None
    ) -> None:
        self.payments.subscriptions["cus_1"] = at_payments
        self.store.stored[USER] = PremiumAccount(
            user_id=USER, customer_id="cus_1", subscription=stored
        )


@pytest.fixture
def setup() -> Setup:
    return Setup()


async def test_first_checkout_makes_the_user_a_customer(setup: Setup) -> None:
    url = await setup.service.start_checkout(USER, Plan.YEARLY)
    again = await setup.service.start_checkout(USER, Plan.MONTHLY)

    assert url == "https://pay.example/cus_1/yearly"
    assert again == "https://pay.example/cus_1/monthly"
    assert setup.store.stored[USER].customer_id == "cus_1"
    # Going to the page is not paying.
    assert await setup.service.find_active(USER) is None


async def test_message_brings_the_state_of_the_payment_service(setup: Setup) -> None:
    await setup.service.start_checkout(USER, Plan.MONTHLY)
    setup.payments.subscriptions["cus_1"] = subscription()

    await setup.service.receive_message(b"cus_1", "signed")
    assert await setup.service.find_active(USER) == subscription()

    # It ended at once, for example after a refund.
    setup.payments.subscriptions["cus_1"] = None
    await setup.service.receive_message(b"cus_1", "signed")
    assert await setup.service.find_active(USER) is None


@pytest.mark.parametrize("body", [b"", b"cus_unknown", b"-cus_unknown"])
async def test_message_about_nobody_here_changes_nothing(
    setup: Setup, body: bytes
) -> None:
    setup.add_customer(subscription(), None)

    await setup.service.receive_message(body, "signed")

    assert await setup.service.find_active(USER) == subscription()


async def test_message_of_someone_else_is_refused(setup: Setup) -> None:
    setup.add_customer(None, subscription())

    with pytest.raises(InvalidPaymentMessageError):
        await setup.service.receive_message(b"cus_1", "forged")

    assert await setup.service.find_active(USER) is None


async def test_deleted_customer_can_become_one_again(setup: Setup) -> None:
    setup.add_customer(subscription(), None)

    await setup.service.receive_message(b"-cus_1", "signed")

    assert await setup.service.find_active(USER) is None
    assert await setup.service.start_checkout(USER, Plan.MONTHLY)


async def test_nobody_pays_twice(setup: Setup) -> None:
    # Paid in another tab, and the message has not arrived yet.
    setup.add_customer(None, subscription())

    with pytest.raises(AlreadyPremiumError):
        await setup.service.start_checkout(USER, Plan.MONTHLY)


async def test_lost_message_about_a_renewal_is_made_up_for(setup: Setup) -> None:
    renewed = subscription(period_ends_at=NOW + timedelta(days=50))
    setup.add_customer(subscription(), renewed)
    assert await setup.service.get_own(USER) == subscription()

    setup.clock.now_is = NOW + timedelta(days=30)

    assert await setup.service.find_active(USER) is None
    assert await setup.service.get_own(USER) == renewed
    assert await setup.service.find_active(USER) == renewed


async def test_lost_message_about_the_first_payment_is_made_up_for(
    setup: Setup,
) -> None:
    setup.add_customer(None, subscription())

    # Not at every look, because most who never paid never will.
    assert await setup.service.get_own(USER) is None
    assert await setup.service.get_own(USER, has_just_paid=True) == subscription()
    assert await setup.service.find_active(USER) == subscription()


async def test_premium_stays_while_the_payment_service_is_down(setup: Setup) -> None:
    setup.add_customer(subscription(period_ends_at=NOW - timedelta(hours=1)), None)
    setup.payments.is_down = True

    assert await setup.service.get_own(USER) is not None


async def test_portal_is_for_customers_only(setup: Setup) -> None:
    with pytest.raises(NoCustomerError):
        await setup.service.open_portal(USER)

    setup.add_customer(None, None)
    assert await setup.service.open_portal(USER) == "https://pay.example/cus_1"


async def test_end_deletes_the_customer(setup: Setup) -> None:
    await setup.service.end(USER)
    setup.add_customer(subscription(), subscription())

    setup.payments.is_down = True
    with pytest.raises(PaymentsUnavailableError):
        await setup.service.end(USER)

    setup.payments.is_down = False
    await setup.service.end(USER)
    assert setup.payments.subscriptions == {}


async def test_nobody_can_pay_without_a_payment_service() -> None:
    service = PremiumService(InMemoryPremium(), None, SetClock())

    for request in (
        service.list_prices(),
        service.start_checkout(USER, Plan.MONTHLY),
        service.receive_message(b"cus_1", "signed"),
    ):
        with pytest.raises(PaymentsUnavailableError):
            await request
    # Accounts can still be deleted.
    await service.end(USER)
