"""Who has Premium. Kept apart from the routes, because Identity needs it, too."""

from functools import lru_cache

from sqlalchemy.ext.asyncio import AsyncSession

from src.core.config import settings
from src.modules.identity.application.exceptions import SubscriptionNotEndedError
from src.modules.premium.application.contracts import PaymentService
from src.modules.premium.application.exceptions import PaymentsUnavailableError
from src.modules.premium.application.premium_service import PremiumService
from src.modules.premium.domain import Plan
from src.modules.premium.infrastructure.unit_of_work import SqlAlchemyPremiumUnitOfWork
from src.shared.clock import SystemClock
from src.shared.domain import UserId


@lru_cache
def payment_service() -> PaymentService | None:
    """Stripe with the keys of the settings, or None without any."""
    if (
        settings.stripe_secret_key is None
        or settings.stripe_webhook_secret is None
        or settings.stripe_price_monthly is None
        or settings.stripe_price_yearly is None
    ):
        return None
    # Loading the library takes more than half a second.
    from stripe import HTTPXClient, StripeClient

    from src.modules.premium.infrastructure.stripe_payments import StripePayments

    return StripePayments(
        StripeClient(
            settings.stripe_secret_key.get_secret_value(),
            http_client=HTTPXClient(timeout=10),
            max_network_retries=1,
        ),
        message_secret=settings.stripe_webhook_secret.get_secret_value(),
        price_ids={
            Plan.MONTHLY: settings.stripe_price_monthly,
            Plan.YEARLY: settings.stripe_price_yearly,
        },
        frontend_url=settings.frontend_url,
    )


def build_premium_service(session: AsyncSession) -> PremiumService:
    return PremiumService(
        SqlAlchemyPremiumUnitOfWork(session), payment_service(), SystemClock()
    )


class PremiumSubscriptions:
    """What Identity ends before it deletes an account."""

    def __init__(self, session: AsyncSession) -> None:
        self._premium = build_premium_service(session)

    async def end(self, user_id: UserId) -> None:
        try:
            await self._premium.end(user_id)
        except PaymentsUnavailableError as error:
            raise SubscriptionNotEndedError() from error
