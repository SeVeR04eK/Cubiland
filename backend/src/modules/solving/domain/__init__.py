"""Framework-independent Solving domain model."""

from src.modules.solving.domain.entities import (
    FIRST_SESSION_NAME,
    MAX_DURATION_MS,
    MAX_SCRAMBLE_LENGTH,
    MAX_SESSION_NAME_LENGTH,
    MAX_SOLVING_METHOD_LENGTH,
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
    SolveFilter,
    SolveRepository,
    SolveSessionRepository,
    SolveSort,
    SortOrder,
)

__all__ = [
    "FIRST_SESSION_NAME",
    "MAX_DURATION_MS",
    "MAX_SCRAMBLE_LENGTH",
    "MAX_SESSION_NAME_LENGTH",
    "MAX_SOLVING_METHOD_LENGTH",
    "InvalidSolveError",
    "InvalidSolveSessionError",
    "Penalty",
    "Solve",
    "SolveFilter",
    "SolveRepository",
    "SolveSession",
    "SolveSessionRepository",
    "SolveSort",
    "SolvingDomainError",
    "SortOrder",
]
