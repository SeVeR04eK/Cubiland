"""Framework-independent Algorithms domain model."""

from src.modules.algorithms.domain.cases import (
    CASE_IDS,
    OLL_CASE_IDS,
    PLL_CASE_IDS,
)
from src.modules.algorithms.domain.entities import (
    MAX_DURATION_MS,
    AlgorithmAttempt,
    CaseAttempts,
    CaseMark,
    CaseRecord,
    Mark,
    RecentAverage,
)
from src.modules.algorithms.domain.exceptions import (
    AlgorithmsDomainError,
    InvalidAlgorithmAttemptError,
    InvalidCaseMarkError,
)
from src.modules.algorithms.domain.repositories import (
    AlgorithmAttemptRepository,
    CaseMarkRepository,
)

__all__ = [
    "CASE_IDS",
    "MAX_DURATION_MS",
    "OLL_CASE_IDS",
    "PLL_CASE_IDS",
    "AlgorithmAttempt",
    "AlgorithmAttemptRepository",
    "AlgorithmsDomainError",
    "CaseAttempts",
    "CaseMark",
    "CaseMarkRepository",
    "CaseRecord",
    "InvalidAlgorithmAttemptError",
    "InvalidCaseMarkError",
    "Mark",
    "RecentAverage",
]
