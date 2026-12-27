from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum

from src.shared.domain import UserId


class Plan(StrEnum):
    """How often a subscription is paid for."""

    MONTHLY = "MONTHLY"
    YEARLY = "YEARLY"


# The payment service repeats a message that did not arrive for three days. Until
# then, a renewal may have happened without Cubiland knowing of it.
RENEWAL_MAY_BE_LATE = timedelta(days=3)


@dataclass(frozen=True, slots=True, kw_only=True)
class Subscription:
    """What a user pays for, as the payment service last described it."""

    plan: Plan
    started_at: datetime
    period_ends_at: datetime
    # It ends with the period instead of being renewed.
    is_cancelled: bool
    # The last payment failed, and the payment service tries it again.
    is_past_due: bool

    def is_active(self, now: datetime) -> bool:
        if self.is_cancelled:
            return now < self.period_ends_at
        return now < self.period_ends_at + RENEWAL_MAY_BE_LATE


@dataclass(frozen=True, slots=True, kw_only=True)
class PremiumAccount:
    """A user whom the payment service knows, because they once went there."""

    user_id: UserId
    customer_id: str
    subscription: Subscription | None = None


@dataclass(frozen=True, slots=True, kw_only=True)
class PlanPrice:
    plan: Plan
    # In the smallest unit of the currency, such as cents.
    amount: int
    currency: str
