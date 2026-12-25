from dataclasses import dataclass
from datetime import datetime, timedelta
from uuid import UUID

from src.modules.algorithms.domain.cases import CASE_IDS
from src.modules.algorithms.domain.exceptions import InvalidAlgorithmAttemptError
from src.shared.domain import UserId

# As for a solve: far above any real attempt.
MAX_DURATION_MS = timedelta(days=1) // timedelta(milliseconds=1)


@dataclass(frozen=True, slots=True, kw_only=True)
class AlgorithmAttempt:
    """One time a user did the moves of a case. It never changes afterwards."""

    id: UUID
    user_id: UserId
    case_id: str
    duration_ms: int
    performed_at: datetime
    created_at: datetime

    def __post_init__(self) -> None:
        if self.id.version != 4:
            raise InvalidAlgorithmAttemptError("The attempt id must be a UUID v4.")
        if self.case_id not in CASE_IDS:
            raise InvalidAlgorithmAttemptError("There is no such case.")
        if not 0 <= self.duration_ms <= MAX_DURATION_MS:
            raise InvalidAlgorithmAttemptError("The duration is out of range.")
        for timestamp in (self.performed_at, self.created_at):
            if timestamp.utcoffset() is None:
                raise InvalidAlgorithmAttemptError("Timestamps must be timezone-aware.")
