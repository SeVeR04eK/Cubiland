from datetime import UTC, datetime, timedelta

import pytest

from src.modules.premium.domain import Plan, Subscription

ENDS = datetime(2026, 12, 26, 12, tzinfo=UTC)


@pytest.mark.parametrize(
    ("is_cancelled", "after", "is_active"),
    [
        (False, timedelta(seconds=-1), True),
        # The renewal may have happened without a message about it yet.
        (False, timedelta(days=2), True),
        (False, timedelta(days=3), False),
        (True, timedelta(seconds=-1), True),
        (True, timedelta(0), False),
    ],
)
def test_subscription_gives_premium_until_its_period_is_over(
    is_cancelled: bool, after: timedelta, is_active: bool
) -> None:
    subscription = Subscription(
        plan=Plan.MONTHLY,
        started_at=ENDS - timedelta(days=30),
        period_ends_at=ENDS,
        is_cancelled=is_cancelled,
        is_past_due=False,
    )

    assert subscription.is_active(ENDS + after) is is_active
