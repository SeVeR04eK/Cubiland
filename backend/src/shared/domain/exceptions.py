class DomainError(Exception):
    """Root of the domain error hierarchy.

    Identity uses this class as its own ``DomainError`` base, so code catching
    Identity's ``DomainError`` also catches shared-kernel errors raised by the
    types Identity's domain is built on (``UserId.parse`` raising
    ``InvalidUserIdError``). It is defined here because the shared kernel must
    not import Identity; ``except`` matches only real subclasses, so a base
    declared in Identity could never cover these errors.
    """


class SharedDomainError(DomainError):
    """Base class for failures of the shared kernel's domain types."""


class InvalidUserIdError(SharedDomainError):
    """Raised when a user identifier is not a UUID v4."""
