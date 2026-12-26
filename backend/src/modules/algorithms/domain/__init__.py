"""Framework-independent Algorithms domain model."""

from src.modules.algorithms.domain.cases import (
    CASE_IDS,
    OLL_CASE_IDS,
    PLL_CASE_IDS,
)
from src.modules.algorithms.domain.entities import (
    MAX_DURATION_MS,
    MAX_MOVES_LENGTH,
    MOVES_PATTERN,
    AlgorithmAttempt,
    CaseAttempts,
    CaseMark,
    CaseRecord,
    ChosenAlgorithm,
    Mark,
    RecentAverage,
)
from src.modules.algorithms.domain.exceptions import (
    AlgorithmsDomainError,
    InvalidAlgorithmAttemptError,
    InvalidCaseMarkError,
    InvalidChosenAlgorithmError,
)
from src.modules.algorithms.domain.repositories import (
    AlgorithmAttemptRepository,
    CaseMarkRepository,
    ChosenAlgorithmRepository,
)

__all__ = [
    "CASE_IDS",
    "MAX_DURATION_MS",
    "MAX_MOVES_LENGTH",
    "MOVES_PATTERN",
    "OLL_CASE_IDS",
    "PLL_CASE_IDS",
    "AlgorithmAttempt",
    "AlgorithmAttemptRepository",
    "AlgorithmsDomainError",
    "CaseAttempts",
    "CaseMark",
    "CaseMarkRepository",
    "CaseRecord",
    "ChosenAlgorithm",
    "ChosenAlgorithmRepository",
    "InvalidAlgorithmAttemptError",
    "InvalidCaseMarkError",
    "InvalidChosenAlgorithmError",
    "Mark",
    "RecentAverage",
]
