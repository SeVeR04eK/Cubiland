"""Framework-independent Practice domain model."""

from src.modules.practice.domain.entities import (
    CASE_ID_PATTERN,
    MAX_ATTEMPT_COUNT,
    MAX_AVERAGE_MS,
    Drill,
    DrillResult,
)
from src.modules.practice.domain.exceptions import (
    InvalidDrillResultError,
    PracticeDomainError,
)
from src.modules.practice.domain.repositories import DrillResultRepository

__all__ = [
    "CASE_ID_PATTERN",
    "MAX_ATTEMPT_COUNT",
    "MAX_AVERAGE_MS",
    "Drill",
    "DrillResult",
    "DrillResultRepository",
    "InvalidDrillResultError",
    "PracticeDomainError",
]
