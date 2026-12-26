from dataclasses import dataclass
from datetime import datetime

from src.modules.algorithms.domain.entities.algorithm_attempt import AlgorithmAttempt


@dataclass(frozen=True, slots=True, kw_only=True)
class CaseRecord:
    """What all attempts of a user at one case come to. There is at least one."""

    case_id: str
    best_ms: int
    attempt_count: int
    first_performed_at: datetime


@dataclass(frozen=True, slots=True, kw_only=True)
class RecentAverage:
    """The mean time of a user's newest attempts at one case."""

    case_id: str
    average_ms: int


@dataclass(frozen=True, slots=True)
class CaseAttempts:
    """The newest attempts at a case, and the record of all of them."""

    latest: list[AlgorithmAttempt]
    # None if the user never tried the case.
    record: CaseRecord | None
