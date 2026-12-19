class SharedDomainError(Exception):
    """Base class for failures of the shared kernel's domain types."""


class InvalidUserIdError(SharedDomainError):
    """Raised when a user identifier is not a UUID v4."""
