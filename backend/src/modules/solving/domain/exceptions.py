class SolvingDomainError(Exception):
    """Base class for Solving domain failures."""


class InvalidSolveError(SolvingDomainError):
    """Raised when a solve is built or changed with an invalid value."""


class InvalidSolveSessionError(SolvingDomainError):
    """Raised when a solve session is built or renamed with an invalid value."""
