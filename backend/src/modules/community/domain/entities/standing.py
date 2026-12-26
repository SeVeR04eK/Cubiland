from dataclasses import dataclass
from enum import StrEnum

from src.shared.domain import UserId

# Nobody has ever solved a cube faster in a competition. A shorter time is most
# often a timer that was stopped by accident.
FASTEST_COUNTED_MS = 2_500


class Board(StrEnum):
    """What users are ranked by. All but STARS are the best times in milliseconds."""

    SINGLE = "SINGLE"
    AO5 = "AO5"
    AO12 = "AO12"
    AO100 = "AO100"
    STARS = "STARS"


@dataclass(frozen=True, slots=True, kw_only=True)
class Standing:
    """The best that a user has reached on a board."""

    user_id: UserId
    board: Board
    value: int


@dataclass(frozen=True, slots=True, kw_only=True)
class Place:
    """Users with the same value share a place, and the next one is left out."""

    number: int
    standing: Standing
