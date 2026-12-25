class PracticeDomainError(Exception):
    """Base class for Practice domain failures."""


class InvalidDrillResultError(PracticeDomainError):
    """Raised when a drill result is built with an invalid value."""
