from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum

from src.modules.progression.domain.exceptions import InvalidGoalError
from src.shared.domain import UserId

MAX_TIME_MS = 86_400_000
MAX_SOLVES_A_DAY = 1_000


class GoalKind(StrEnum):
    """What a goal is about. Those with a time are named like in Statistics."""

    SINGLE = "SINGLE"
    AO5 = "AO5"
    AO12 = "AO12"
    AO100 = "AO100"
    SOLVES_A_DAY = "SOLVES_A_DAY"

    @property
    def max_target(self) -> int:
        return MAX_SOLVES_A_DAY if self is GoalKind.SOLVES_A_DAY else MAX_TIME_MS


@dataclass(frozen=True, slots=True, kw_only=True)
class Goal:
    """What a user wants to reach, with one goal of each kind at most.

    ``target`` is the number of solves, or the time in milliseconds that a
    result has to be faster than.
    """

    user_id: UserId
    kind: GoalKind
    target: int
    set_at: datetime

    def __post_init__(self) -> None:
        if not 1 <= self.target <= self.kind.max_target:
            raise InvalidGoalError("The goal is out of reach.")
        if self.set_at.utcoffset() is None:
            raise InvalidGoalError("Timestamps must be timezone-aware.")
