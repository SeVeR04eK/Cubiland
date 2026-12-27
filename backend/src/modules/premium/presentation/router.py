from collections.abc import Awaitable, Callable, Iterator
from contextlib import contextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status

from src.core.rate_limiting import limiter
from src.modules.premium.application.exceptions import (
    AlreadyPremiumError,
    InvalidPaymentMessageError,
    NoCustomerError,
    PaymentsUnavailableError,
)
from src.modules.premium.application.premium_service import PremiumService
from src.modules.premium.presentation.schemas import (
    CheckoutRequest,
    OwnPremiumResponse,
    PaymentPageResponse,
    PlanListResponse,
    PlanResponse,
)
from src.shared.domain import UserId


def build_router(
    premium_is_on: Callable[..., Awaitable[None]],
    current_user_id: Callable[..., Awaitable[UserId]],
    premium_service: Callable[..., Awaitable[PremiumService]],
) -> APIRouter:
    router = APIRouter(tags=["premium"])
    router.include_router(
        _premium_router(current_user_id, premium_service),
        dependencies=[Depends(premium_is_on)],
    )
    type Premium = Annotated[PremiumService, Depends(premium_service)]

    # Also while Premium is switched off: subscriptions can still be running, and
    # those who have one must have it if it is switched on again. Stripe sends many
    # messages from few addresses, which the usual limit would refuse.
    @router.post("/webhooks/stripe", status_code=status.HTTP_204_NO_CONTENT)
    @limiter.exempt
    async def receive_stripe_message(
        request: Request,
        premium: Premium,
        stripe_signature: Annotated[str, Header()] = "",
    ) -> None:
        """Stripe calls this when a subscription changes, and again if it fails."""
        with _http_errors():
            await premium.receive_message(await request.body(), stripe_signature)

    return router


def _premium_router(
    current_user_id: Callable[..., Awaitable[UserId]],
    premium_service: Callable[..., Awaitable[PremiumService]],
) -> APIRouter:
    router = APIRouter(prefix="/premium")
    type Premium = Annotated[PremiumService, Depends(premium_service)]
    type CurrentUser = Annotated[UserId, Depends(current_user_id)]

    @router.get("/plans")
    async def list_plans(premium: Premium) -> PlanListResponse:
        """What Premium costs."""
        with _http_errors():
            prices = await premium.list_prices()
        return PlanListResponse(
            items=[PlanResponse.from_price(price) for price in prices]
        )

    @router.get("/me")
    async def get_own_premium(
        user_id: CurrentUser, premium: Premium, paid: bool = False
    ) -> OwnPremiumResponse:
        """With ``paid`` for a user who comes back from the payment page."""
        return OwnPremiumResponse.from_subscription(
            await premium.get_own(user_id, has_just_paid=paid)
        )

    @router.post("/checkout")
    @limiter.limit("20/hour")
    async def start_checkout(
        request: Request, body: CheckoutRequest, user_id: CurrentUser, premium: Premium
    ) -> PaymentPageResponse:
        """Prepare the page of the payment service where the user pays."""
        with _http_errors():
            return PaymentPageResponse(
                url=await premium.start_checkout(user_id, body.plan)
            )

    @router.post("/portal")
    @limiter.limit("20/hour")
    async def open_portal(
        request: Request, user_id: CurrentUser, premium: Premium
    ) -> PaymentPageResponse:
        """Prepare the page where the user changes or cancels the subscription."""
        with _http_errors():
            return PaymentPageResponse(url=await premium.open_portal(user_id))

    return router


@contextmanager
def _http_errors() -> Iterator[None]:
    try:
        yield
    except InvalidPaymentMessageError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST) from None
    except NoCustomerError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    except AlreadyPremiumError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="You already have Premium."
        ) from None
    except PaymentsUnavailableError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The payment service does not answer. Try it again later.",
        ) from None
