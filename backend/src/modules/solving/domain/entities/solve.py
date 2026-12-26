from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from enum import StrEnum
from typing import TypedDict
from uuid import UUID

from src.modules.solving.domain.exceptions import InvalidSolveError
from src.shared.domain import UserId

# Far above any real solve; it keeps nonsense out of the statistics.
MAX_DURATION_MS = timedelta(days=1) // timedelta(milliseconds=1)
# These columns are unbounded text; the rules here are their only limits.
MAX_SCRAMBLE_LENGTH = 500
MAX_NOTE_LENGTH = 1_000
MAX_RECONSTRUCTION_LENGTH = 2_000
# What the penalty PLUS_TWO adds to the measured time.
PLUS_TWO_MS = 2_000


class Penalty(StrEnum):
    NONE = "NONE"
    PLUS_TWO = "PLUS_TWO"
    DNF = "DNF"


class SolveChanges(TypedDict, total=False):
    """What the user may change about a solve. What is missing stays as it is."""

    penalty: Penalty
    note: str | None
    reconstruction: str | None


@dataclass(frozen=True, slots=True, kw_only=True)
class Solve:
    """A completed solve.

    ``duration_ms`` is the time the timer measured. A penalty is kept beside it
    and never added to it, so removing the penalty restores the exact time.
    ``reconstruction`` is the solution as the user has written it down.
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
    note: str | None = None
    reconstruction: str | None = None

    def __post_init__(self) -> None:
        if self.id.version != 4:
            raise InvalidSolveError("The solve id must be a UUID v4.")
        if not 0 <= self.duration_ms <= MAX_DURATION_MS:
            raise InvalidSolveError("The solve duration is out of range.")
        _validate_text(self.scramble, "scramble", MAX_SCRAMBLE_LENGTH)
        _validate_text(self.note, "note", MAX_NOTE_LENGTH)
        _validate_text(self.reconstruction, "reconstruction", MAX_RECONSTRUCTION_LENGTH)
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

    def changed(self, changes: SolveChanges, at: datetime) -> Solve:
        """Return the solve with these changes; the measured time stays as it is."""
        changed = replace(self, **changes)
        if changed == self:
            return self
        # A server clock that was set back must not move this backwards.
        return replace(changed, updated_at=max(at, self.updated_at))


def _validate_text(text: str | None, name: str, longest: int) -> None:
    if text is None:
        return
    # PostgreSQL text columns cannot store NUL characters.
    if not text.strip() or len(text) > longest or "\x00" in text:
        raise InvalidSolveError(f"The {name} is empty, too long or invalid.")
