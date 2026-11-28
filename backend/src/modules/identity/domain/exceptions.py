class DomainError(Exception):
    """Base class for Identity domain failures."""


class InvalidUserIdError(DomainError):
    """Raised when a user identifier is not a UUID v4."""


class InvalidEmailError(DomainError):
    """Raised when an email address is malformed."""


class InvalidUsernameError(DomainError):
    """Raised when a username violates the Identity username policy."""


class InvalidPasswordHashError(DomainError):
    """Raised when a password hash is not a non-empty string."""


class InvalidUserStateError(DomainError):
    """Raised when a User is constructed or changed to an invalid state."""


class UserNotFoundError(DomainError):
    """Raised when a requested user does not exist."""

    def __init__(self, message: str = "User was not found.") -> None:
        super().__init__(message)


class EmailAlreadyExistsError(DomainError):
    """Raised when an email address is already associated with a user."""

    def __init__(self, message: str = "Email address is already in use.") -> None:
        super().__init__(message)


class UsernameAlreadyExistsError(DomainError):
    """Raised when a username is already associated with a user."""

    def __init__(self, message: str = "Username is already in use.") -> None:
        super().__init__(message)
