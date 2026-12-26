"""Framework-independent Solving domain model."""

from src.modules.solving.domain.entities import (
    FIRST_SESSION_NAME,
    MAX_DURATION_MS,
    MAX_SCRAMBLE_LENGTH,
    MAX_SESSION_NAME_LENGTH,
    PLUS_TWO_MS,
    Penalty,
    Solve,
    SolveSession,
)
from src.modules.solving.domain.exceptions import (
    InvalidSolveError,
    InvalidSolveSessionError,
    SolvingDomainError,
)
from src.modules.solving.domain.repositories import (
    FastestSolve,
    SessionSummary,
    SessionTimes,
    SolveFilter,
    SolveGroup,
    SolveMilestones,
    SolveRepository,
    SolveResultRepository,
    SolveSessionRepository,
    SolveSort,
    SolveSummary,
    SortOrder,
)

__all__ = [
    "FIRST_SESSION_NAME",
    "MAX_DURATION_MS",
    "MAX_SCRAMBLE_LENGTH",
    "MAX_SESSION_NAME_LENGTH",
    "PLUS_TWO_MS",
    "FastestSolve",
    "InvalidSolveError",
    "InvalidSolveSessionError",
    "Penalty",
    "SessionSummary",
    "Solve",
    "SolveFilter",
    "SessionTimes",
    "SolveGroup",
    "SolveMilestones",
    "SolveRepository",
    "SolveResultRepository",
    "SolveSession",
    "SolveSessionRepository",
    "SolveSort",
    "SolveSummary",
    "SolvingDomainError",
    "SortOrder",
]
