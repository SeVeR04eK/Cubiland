from datetime import datetime

from pydantic import BaseModel, Field

from src.modules.premium.domain import Plan, PlanPrice, Subscription


class PlanResponse(BaseModel):
    plan: Plan
    amount: int = Field(description="In the smallest unit of the currency.")
    currency: str = Field(description="Three letters, such as EUR.")

    @classmethod
    def from_price(cls, price: PlanPrice) -> PlanResponse:
        return cls(plan=price.plan, amount=price.amount, currency=price.currency)


class PlanListResponse(BaseModel):
    items: list[PlanResponse]


class SubscriptionResponse(BaseModel):
    plan: Plan
    period_ends_at: datetime = Field(
        description="When it ends if it is cancelled, or else is paid for again."
    )
    is_cancelled: bool
    is_past_due: bool = Field(
        description="Whether the last payment failed and is tried again."
    )


class OwnPremiumResponse(BaseModel):
    subscription: SubscriptionResponse | None = Field(
        description="Null for a user without Premium."
    )

    @classmethod
    def from_subscription(cls, own: Subscription | None) -> OwnPremiumResponse:
        if own is None:
            return cls(subscription=None)
        return cls(
            subscription=SubscriptionResponse(
                plan=own.plan,
                period_ends_at=own.period_ends_at,
                is_cancelled=own.is_cancelled,
                is_past_due=own.is_past_due,
            )
        )


class CheckoutRequest(BaseModel):
    plan: Plan


class PaymentPageResponse(BaseModel):
    url: str = Field(description="A page of the payment service. It works once.")
