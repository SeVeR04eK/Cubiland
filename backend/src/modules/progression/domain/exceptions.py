class ProgressionDomainError(Exception):
    """Base class for Progression domain failures."""


class InvalidGoalError(ProgressionDomainError):
    """Raised when a goal is built with an invalid value."""
