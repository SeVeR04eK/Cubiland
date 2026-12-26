"""Shared kernel: framework-free domain types that several modules use.

Modules may import from here; this package must never import a module, the
composition root, or framework/infrastructure code.
"""

from src.shared.domain.exceptions import (
    DomainError,
    InvalidUserIdError,
    SharedDomainError,
)
from src.shared.domain.user_id import UserId
from src.shared.domain.weeks import WeekCount, end_of, start_of, week_of

__all__ = [
    "DomainError",
    "InvalidUserIdError",
    "SharedDomainError",
    "UserId",
    "WeekCount",
    "end_of",
    "start_of",
    "week_of",
]
