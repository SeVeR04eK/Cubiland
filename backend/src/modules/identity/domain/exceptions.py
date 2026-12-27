# Identity's base is the shared kernel's root rather than a class of its own,
# so ``except DomainError`` also covers errors from the shared types Identity's
# domain uses (``InvalidUserIdError`` from ``UserId``). See the shared class.
from src.shared.domain.exceptions import DomainError


class InvalidEmailError(DomainError):
    """Raised when an email address is malformed."""


class InvalidPasswordHashError(DomainError):
    """Raised when a password hash is not a non-empty string."""


class InvalidUserStateError(DomainError):
    """Raised when a User is constructed or changed to an invalid state."""


class InvalidEmailVerificationTokenError(DomainError):
    """Raised when an email verification token is invalid, expired or consumed."""


class InvalidEmailChangeError(DomainError):
    """Raised when a change of the email address is unknown, expired or used."""


class InvalidPasswordResetTokenError(DomainError):
    """Raised when a password reset token is invalid, expired or consumed."""


class UserNotFoundError(DomainError):
    """Raised when a requested user does not exist."""

    def __init__(self, message: str = "User was not found.") -> None:
        super().__init__(message)


class EmailAlreadyExistsError(DomainError):
    """Raised when an email address is already associated with a user."""

    def __init__(self, message: str = "Email address is already in use.") -> None:
        super().__init__(message)


class InvalidCredentialsError(DomainError):
    """Raised when authentication credentials are invalid."""


class InactiveUserError(DomainError):
    """Raised when an existing account is inactive."""


class UnverifiedUserError(DomainError):
    """Raised when an existing account is not verified."""


class GoogleAccountTakenError(DomainError):
    """Raised when a Google account already opens another account, or the user has one."""


class LastSignInMethodError(DomainError):
    """Raised when a user would be left without any way to sign in."""


class InvalidRefreshSessionError(DomainError):
    """Raised when a refresh session is missing, invalid or expired."""


class InvalidAccessTokenError(DomainError):
    """Raised when an access token is missing or invalid."""


class InvalidCsrfTokenError(DomainError):
    """Raised when a CSRF token or Origin is invalid."""


class InvalidPasswordError(DomainError):
    """Raised when a plaintext password violates the account password policy."""


class CompromisedPasswordCheckUnavailableError(DomainError):
    """Raised when known-compromised-password validation is unavailable."""


class LoginRateLimitExceededError(DomainError):
    """Raised when account-aware login throttling rejects a request."""


class AccountThrottleUnavailableError(DomainError):
    """Raised when account-aware login throttling cannot access Redis."""
