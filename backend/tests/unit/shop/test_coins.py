from datetime import UTC, datetime, timedelta

import pytest

from src.modules.progression.domain import ACHIEVEMENTS, Achievement
from src.modules.shop.domain import (
    CoinEntry,
    CoinSource,
    Deed,
    balance_of,
    coins_for,
    in_order,
)
from src.shared.domain import UserId

NOW = datetime(2026, 12, 26, 12, tzinfo=UTC)
USER = UserId.new()


def _entry(
    source: CoinSource,
    reference: str,
    amount: int,
    *,
    happened_at: datetime = NOW,
    created_at: datetime = NOW,
) -> CoinEntry:
    return CoinEntry(
        user_id=USER,
        source=source,
        reference=reference,
        amount=amount,
        happened_at=happened_at,
        created_at=created_at,
    )


@pytest.mark.parametrize(
    ("source", "reference", "coins"),
    [
        (CoinSource.LESSON, "0b9c1a52-6a0e-4f0e-9a53-0f4b7c1d2e3f", 20),
        (CoinSource.CHALLENGE, "2026-12-21 SOLVE_DAYS", 20),
        (CoinSource.ACHIEVEMENT, "FIRST_SOLVE", 20),
        (CoinSource.ACHIEVEMENT, "SUB_60", 100),
        # Their lessons bring coins already.
        (CoinSource.ACHIEVEMENT, "OFF_THE_GROUND", 0),
        (CoinSource.ACHIEVEMENT, "BEGINNER_GRADUATE", 0),
        (CoinSource.PURCHASE, "MAT_MOSS", 0),
    ],
)
def test_a_deed_brings_its_coins(source: CoinSource, reference: str, coins: int):
    assert coins_for(Deed(source, reference, NOW)) == coins


def test_a_harder_achievement_never_brings_fewer_coins_than_first_solve() -> None:
    lessons = {Achievement.OFF_THE_GROUND, Achievement.BEGINNER_GRADUATE}
    for rule in ACHIEVEMENTS:
        if rule.achievement not in lessons:
            deed = Deed(CoinSource.ACHIEVEMENT, rule.achievement.value, NOW)
            assert coins_for(deed) >= 20, rule


def test_the_order_is_that_of_the_balance() -> None:
    later = NOW + timedelta(minutes=5)
    lesson = _entry(CoinSource.LESSON, "a", 20, happened_at=NOW - timedelta(days=3))
    solve = _entry(CoinSource.ACHIEVEMENT, "SUB_60", 100)
    purchase = _entry(CoinSource.PURCHASE, "MAT_MOSS", -40)
    # Saved after the purchase, although it is from the day before.
    late = _entry(
        CoinSource.ACHIEVEMENT,
        "CENTURY",
        50,
        happened_at=NOW - timedelta(days=1),
        created_at=later,
    )

    entries = [late, purchase, solve, lesson]

    assert in_order(entries) == [lesson, solve, purchase, late]
    assert balance_of(entries) == 130
