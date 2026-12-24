from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from enum import StrEnum
from uuid import UUID

from src.modules.solving.domain.exceptions import InvalidSolveError
from src.shared.domain import UserId

# Far above any real solve; it keeps nonsense out of the statistics.
MAX_DURATION_MS = timedelta(days=1) // timedelta(milliseconds=1)
# The scramble column is unbounded text; this rule is its only limit.
MAX_SCRAMBLE_LENGTH = 500
# What the penalty PLUS_TWO adds to the measured time.
PLUS_TWO_MS = 2_000


class Penalty(StrEnum):
    NONE = "NONE"
    PLUS_TWO = "PLUS_TWO"
    DNF = "DNF"


@dataclass(frozen=True, slots=True, kw_only=True)
class Solve:
    """A completed solve.

    ``duration_ms`` is the time the timer measured. A penalty is kept beside it
    and never added to it, so removing the penalty restores the exact time.
    """

    id: UUID
    user_id: UserId
    session_id: UUID
    duration_ms: int
    penalty: Penalty
    scramble: str | None
    solved_at: datetime
    created_at: datetime
    updated_at: datetime

    def __post_init__(self) -> None:
        if self.id.version != 4:
            raise InvalidSolveError("The solve id must be a UUID v4.")
        if not 0 <= self.duration_ms <= MAX_DURATION_MS:
            raise InvalidSolveError("The solve duration is out of range.")
        _validate_scramble(self.scramble)
        for timestamp in (self.solved_at, self.created_at, self.updated_at):
            if timestamp.utcoffset() is None:
                raise InvalidSolveError("Solve timestamps must be timezone-aware.")

    @property
    def result_ms(self) -> int | None:
        """The time that counts: with the penalty, and None for a DNF."""
        if self.penalty is Penalty.DNF:
            return None
        if self.penalty is Penalty.PLUS_TWO:
            return self.duration_ms + PLUS_TWO_MS
        return self.duration_ms

    def corrected(self, penalty: Penalty, at: datetime) -> Solve:
        """Return the solve with another penalty; the measured time stays as it is."""
        if penalty == self.penalty:
            return self
        return replace(
            self,
            penalty=penalty,
            # A server clock that was set back must not move this backwards.
            updated_at=max(at, self.updated_at),
        )


def _validate_scramble(scramble: str | None) -> None:
    if scramble is None:
        return
    # PostgreSQL text columns cannot store NUL characters.
    if (
        not scramble.strip()
        or len(scramble) > MAX_SCRAMBLE_LENGTH
        or "\x00" in scramble
    ):
        raise InvalidSolveError("The scramble is empty, too long or invalid.")
