from dataclasses import dataclass
from datetime import date, datetime
from enum import StrEnum
from types import MappingProxyType

from src.shared.domain import UserId


class ChallengeKind(StrEnum):
    """What has to be done often enough within one week."""

    SOLVES = "SOLVES"
    # Days, in UTC, with at least one solve.
    SOLVE_DAYS = "SOLVE_DAYS"
    # Algorithms that were timed, and the different cases among them.
    ALGORITHMS = "ALGORITHMS"
    CASES = "CASES"
    # Drills that were finished.
    DRILLS = "DRILLS"


@dataclass(frozen=True, slots=True)
class Challenge:
    kind: ChallengeKind
    target: int


@dataclass(frozen=True, slots=True, kw_only=True)
class CompletedChallenge:
    """A challenge that a user has met. It stays, also when a solve is deleted."""

    user_id: UserId
    week: date
    kind: ChallengeKind
    completed_at: datetime


# The week with the first challenges. Nothing done earlier completes one.
FIRST_WEEK = date(2026, 12, 21)

# The weeks take turns. A change here would also change the weeks that are over,
# where completed challenges may not be stored yet. A new rotation therefore has
# to begin with a week that is still to come.
_ROTATION = (
    (
        Challenge(ChallengeKind.SOLVES, 50),
        Challenge(ChallengeKind.SOLVE_DAYS, 4),
        Challenge(ChallengeKind.DRILLS, 5),
    ),
    (
        Challenge(ChallengeKind.SOLVES, 100),
        Challenge(ChallengeKind.CASES, 10),
        Challenge(ChallengeKind.DRILLS, 3),
    ),
    (
        Challenge(ChallengeKind.SOLVES, 75),
        Challenge(ChallengeKind.SOLVE_DAYS, 5),
        Challenge(ChallengeKind.ALGORITHMS, 50),
    ),
    (
        Challenge(ChallengeKind.SOLVES, 100),
        Challenge(ChallengeKind.CASES, 21),
        Challenge(ChallengeKind.DRILLS, 5),
    ),
)

# Every number that a kind asks for in some week.
CHALLENGE_TARGETS = MappingProxyType(
    {
        kind: tuple(
            sorted(
                {
                    challenge.target
                    for challenges in _ROTATION
                    for challenge in challenges
                    if challenge.kind is kind
                }
            )
        )
        for kind in ChallengeKind
    }
)


# The first of a week is for everyone. The others can belong to Premium.
_FREE_CHALLENGES = 1


def challenges_of(week: date) -> tuple[Challenge, ...]:
    """The challenges of a week, which are the same for everyone."""
    return _ROTATION[(week - FIRST_WEEK).days // 7 % len(_ROTATION)]


def free_challenges_of(week: date) -> tuple[Challenge, ...]:
    return challenges_of(week)[:_FREE_CHALLENGES]
