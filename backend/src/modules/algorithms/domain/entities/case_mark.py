from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum

from src.modules.algorithms.domain.cases import CASE_IDS
from src.modules.algorithms.domain.exceptions import InvalidCaseMarkError
from src.shared.domain import UserId


class Mark(StrEnum):
    LEARNING = "LEARNING"
    LEARNED = "LEARNED"


@dataclass(frozen=True, slots=True, kw_only=True)
class CaseMark:
    """How well a user says to know a case. A case without one is not begun."""

    user_id: UserId
    case_id: str
    mark: Mark
    marked_at: datetime

    def __post_init__(self) -> None:
        if self.case_id not in CASE_IDS:
            raise InvalidCaseMarkError("There is no such case.")
        if self.marked_at.utcoffset() is None:
            raise InvalidCaseMarkError("Timestamps must be timezone-aware.")
