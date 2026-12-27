from dataclasses import replace

from src.modules.premium.application.contracts import PaymentService
from src.modules.premium.application.exceptions import (
    AlreadyPremiumError,
    NoCustomerError,
    PaymentsUnavailableError,
)
from src.modules.premium.application.unit_of_work import PremiumUnitOfWork
from src.modules.premium.domain import (
    Plan,
    PlanPrice,
    PremiumAccount,
    Subscription,
)
from src.shared.clock import Clock
from src.shared.domain import UserId


class PremiumService:
    """Who has Premium, and how to get and end it.

    What is stored here is a copy of what the payment service knows, so that a
    page does not have to wait for it. ``payments`` is None on a server without
    one: nobody can pay there.
    """

    def __init__(
        self,
        unit_of_work: PremiumUnitOfWork,
        payments: PaymentService | None,
        clock: Clock,
    ) -> None:
        self._unit_of_work = unit_of_work
        self._payments = payments
        self._clock = clock

    async def list_prices(self) -> list[PlanPrice]:
        return await self._require_payments().list_prices()

    async def find_active(self, user_id: UserId) -> Subscription | None:
        """The subscription that gives the user Premium now."""
        return self._active(await self._find_account(user_id))

    async def get_own(
        self, user_id: UserId, *, has_just_paid: bool = False
    ) -> Subscription | None:
        """The same, but after a look at the payment service if it is due.

        The message about a payment can be lost, for example while the server is
        down. The user must not lose what they have paid for.
        """
        account = await self._find_account(user_id)
        subscription = account.subscription if account else None
        is_due = (
            has_just_paid
            if subscription is None
            else subscription.period_ends_at <= self._clock.now()
        )
        if account is not None and is_due:
            try:
                account = await self._refresh(account.customer_id)
            except PaymentsUnavailableError:
                # The next visit tries it again.
                pass
        return self._active(account)

    async def start_checkout(self, user_id: UserId, plan: Plan) -> str:
        payments = self._require_payments()
        account = await self._find_account(user_id)
        if account is None:
            account = await self._add_account(user_id)
        else:
            # They may have paid a moment ago in another tab.
            account = await self._refresh(account.customer_id) or account
        if self._active(account) is not None:
            raise AlreadyPremiumError()
        return await payments.start_checkout(account.customer_id, plan)

    async def open_portal(self, user_id: UserId) -> str:
        account = await self._find_account(user_id)
        if account is None:
            raise NoCustomerError()
        return await self._require_payments().open_portal(account.customer_id)

    async def receive_message(self, body: bytes, signature: str) -> None:
        message = self._require_payments().read_message(body, signature)
        if message is None:
            return
        if message.is_customer_deleted:
            async with self._unit_of_work.transaction() as work:
                await work.accounts.delete_customer(message.customer_id)
        else:
            await self._refresh(message.customer_id)

    async def end(self, user_id: UserId) -> None:
        """End what the user pays for, because the account is about to be deleted."""
        account = await self._find_account(user_id)
        if account is not None:
            await self._require_payments().delete_customer(account.customer_id)

    async def _add_account(self, user_id: UserId) -> PremiumAccount:
        customer_id = await self._require_payments().create_customer()
        async with self._unit_of_work.transaction() as work:
            # A second click can have been faster. Its customer is used then, and
            # this one stays without any data.
            return await work.accounts.get_or_add(
                PremiumAccount(user_id=user_id, customer_id=customer_id)
            )

    async def _refresh(self, customer_id: str) -> PremiumAccount | None:
        payments = self._require_payments()
        async with self._unit_of_work.transaction() as work:
            # Locked while the payment service answers, so that an older answer
            # cannot overwrite a newer one.
            account = await work.accounts.get_by_customer_for_update(customer_id)
            if account is None:
                return None
            subscription = await payments.find_subscription(customer_id)
            if subscription != account.subscription:
                account = replace(account, subscription=subscription)
                await work.accounts.update(account)
            return account

    async def _find_account(self, user_id: UserId) -> PremiumAccount | None:
        async with self._unit_of_work.transaction() as work:
            return await work.accounts.get(user_id)

    def _active(self, account: PremiumAccount | None) -> Subscription | None:
        subscription = account.subscription if account else None
        if subscription is None or not subscription.is_active(self._clock.now()):
            return None
        return subscription

    def _require_payments(self) -> PaymentService:
        if self._payments is None:
            raise PaymentsUnavailableError()
        return self._payments
