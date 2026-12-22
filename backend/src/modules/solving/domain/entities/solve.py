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
# Matches the column length in SolveModel.
MAX_SOLVING_METHOD_LENGTH = 50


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
    solving_method: str | None
    solved_at: datetime
    created_at: datetime
    updated_at: datetime

    def __post_init__(self) -> None:
        if self.id.version != 4:
            raise InvalidSolveError("The solve id must be a UUID v4.")
        if not 0 <= self.duration_ms <= MAX_DURATION_MS:
            raise InvalidSolveError("The solve duration is out of range.")
        _validate_text("scramble", self.scramble, MAX_SCRAMBLE_LENGTH)
        _validate_text("solving method", self.solving_method, MAX_SOLVING_METHOD_LENGTH)
        for timestamp in (self.solved_at, self.created_at, self.updated_at):
            if timestamp.utcoffset() is None:
                raise InvalidSolveError("Solve timestamps must be timezone-aware.")

    def corrected(
        self, *, penalty: Penalty, solving_method: str | None, at: datetime
    ) -> Solve:
        """Return the solve with other details; what was measured stays as it is."""
        if (penalty, solving_method) == (self.penalty, self.solving_method):
            return self
        return replace(
            self,
            penalty=penalty,
            solving_method=solving_method,
            # A server clock that was set back must not move this backwards.
            updated_at=max(at, self.updated_at),
        )


def _validate_text(field: str, value: str | None, max_length: int) -> None:
    if value is None:
        return
    # PostgreSQL text columns cannot store NUL characters.
    if not value.strip() or len(value) > max_length or "\x00" in value:
        raise InvalidSolveError(f"The {field} is empty, too long or invalid.")
