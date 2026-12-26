import re
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from uuid import UUID

from src.modules.practice.domain.exceptions import InvalidDrillResultError
from src.shared.domain import UserId

# Above any drill of today, which has at most ten attempts.
MAX_ATTEMPT_COUNT = 100
# As for a solve: far above any real attempt.
MAX_AVERAGE_MS = timedelta(days=1) // timedelta(milliseconds=1)
# The set and the name of a case, such as "pll-t", "oll-27" or "f2l-4". The cases
# themselves are content of the frontend.
CASE_ID_PATTERN = r"^(pll|oll|f2l)-[a-z0-9]{1,2}$"


class Drill(StrEnum):
    NAME_THE_CASE = "NAME_THE_CASE"
    ONE_ALGORITHM = "ONE_ALGORITHM"
    SLOWEST_CASES = "SLOWEST_CASES"
    WHITE_CROSS = "WHITE_CROSS"
    SLOW_SOLVE = "SLOW_SOLVE"


@dataclass(frozen=True, slots=True, kw_only=True)
class _Measures:
    """What a drill measures. A result has these values and no others."""

    case: bool = False
    successes: bool = False
    average: bool = False


_MEASURES = {
    # Right answers, and how long an answer took.
    Drill.NAME_THE_CASE: _Measures(successes=True, average=True),
    # How long one repetition of the algorithm took.
    Drill.ONE_ALGORITHM: _Measures(case=True, average=True),
    # The same over several cases, so there is no single one to name.
    Drill.SLOWEST_CASES: _Measures(average=True),
    # Crosses built in one go. Planning has no clock, so there is no time.
    Drill.WHITE_CROSS: _Measures(successes=True),
    # Solves without stopping, and the time that was hidden until the end.
    Drill.SLOW_SOLVE: _Measures(successes=True, average=True),
}


@dataclass(frozen=True, slots=True, kw_only=True)
class DrillResult:
    """What came out of a finished drill. It never changes afterwards."""

    id: UUID
    user_id: UserId
    drill: Drill
    case_id: str | None
    attempt_count: int
    success_count: int | None
    average_ms: int | None
    finished_at: datetime
    created_at: datetime

    def __post_init__(self) -> None:
        if self.id.version != 4:
            raise InvalidDrillResultError("The result id must be a UUID v4.")
        self._require_the_measures_of_the_drill()
        if self.case_id is not None and not re.fullmatch(CASE_ID_PATTERN, self.case_id):
            raise InvalidDrillResultError("The case id is invalid.")
        if not 1 <= self.attempt_count <= MAX_ATTEMPT_COUNT:
            raise InvalidDrillResultError("The number of attempts is out of range.")
        if (
            self.success_count is not None
            and not 0 <= self.success_count <= self.attempt_count
        ):
            raise InvalidDrillResultError("There are more successes than attempts.")
        if self.average_ms is not None and not 0 <= self.average_ms <= MAX_AVERAGE_MS:
            raise InvalidDrillResultError("The average time is out of range.")
        for timestamp in (self.finished_at, self.created_at):
            if timestamp.utcoffset() is None:
                raise InvalidDrillResultError("Timestamps must be timezone-aware.")

    def _require_the_measures_of_the_drill(self) -> None:
        measures = _MEASURES[self.drill]
        for name, value, belongs in (
            ("case_id", self.case_id, measures.case),
            ("success_count", self.success_count, measures.successes),
            ("average_ms", self.average_ms, measures.average),
        ):
            if belongs and value is None:
                raise InvalidDrillResultError(f"{self.drill} needs {name}.")
            if not belongs and value is not None:
                raise InvalidDrillResultError(f"{self.drill} has no {name}.")
