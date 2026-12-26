from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum

from src.modules.progression.domain import Achievement
from src.shared.domain import UserId

LESSON_COINS = 20
CHALLENGE_COINS = 20

# "Off the ground" and "Beginner graduate" bring none, because their lessons do.
ACHIEVEMENT_COINS = {
    Achievement.FIRST_SOLVE: 20,
    Achievement.SHARP_EYE: 30,
    Achievement.CENTURY: 50,
    Achievement.SUB_60: 100,
    Achievement.SUB_30: 100,
    Achievement.PLL_COMPLETE: 100,
    Achievement.FIVE_HUNDRED: 100,
    Achievement.SUB_20: 100,
    Achievement.OLL_COMPLETE: 150,
    Achievement.THOUSAND: 150,
    Achievement.SUB_15: 150,
    Achievement.SUB_10: 200,
}


class CoinSource(StrEnum):
    """Why the coins of a user became more or fewer."""

    ACHIEVEMENT = "ACHIEVEMENT"
    # Of a week.
    CHALLENGE = "CHALLENGE"
    LESSON = "LESSON"
    PURCHASE = "PURCHASE"


@dataclass(frozen=True, slots=True)
class Deed:
    """An achievement, a challenge or a lesson, which can bring coins."""

    source: CoinSource
    # The name of the achievement, the week and kind of the challenge, or the id of
    # the lesson.
    reference: str
    done_at: datetime


@dataclass(frozen=True, slots=True, kw_only=True)
class CoinEntry:
    """A change of a user's coins.

    A user has at most one entry for a source and its reference: a deed is never
    rewarded twice, and an item is never bought twice.
    """

    user_id: UserId
    source: CoinSource
    # For a purchase, the item.
    reference: str
    # Below zero for a purchase.
    amount: int
    # The time of the deed, which can be long before it is rewarded.
    happened_at: datetime
    created_at: datetime


def coins_for(deed: Deed) -> int:
    match deed.source:
        case CoinSource.LESSON:
            return LESSON_COINS
        case CoinSource.CHALLENGE:
            return CHALLENGE_COINS
        case CoinSource.ACHIEVEMENT:
            return ACHIEVEMENT_COINS.get(Achievement(deed.reference), 0)
        case CoinSource.PURCHASE:
            return 0


def balance_of(entries: Iterable[CoinEntry]) -> int:
    return sum(entry.amount for entry in entries)


def in_order(entries: Iterable[CoinEntry]) -> list[CoinEntry]:
    """The entries as they changed the balance, oldest first.

    Deeds are rewarded before anything is bought, so the balance after each entry
    is never below zero.
    """
    return sorted(
        entries,
        key=lambda entry: (
            entry.created_at,
            entry.source is CoinSource.PURCHASE,
            entry.happened_at,
        ),
    )
