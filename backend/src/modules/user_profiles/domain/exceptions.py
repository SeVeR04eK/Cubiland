class UserProfileDomainError(Exception):
    """Base class for User Profiles domain failures."""


class InvalidUserProfileIdError(UserProfileDomainError):
    """Raised when a profile identifier is not a UUID v4."""


class InvalidUserProfileError(UserProfileDomainError):
    """Raised when a UserProfile is constructed or changed to an invalid state."""


class InvalidUserSettingsError(UserProfileDomainError):
    """Raised when settings contain a value that is not supported."""


class InvalidUsernameError(UserProfileDomainError):
    """Raised when a username violates the profile username policy."""


class UsernameAlreadyExistsError(UserProfileDomainError):
    """Raised when a username is already associated with a profile."""

    def __init__(self, message: str = "Username is already in use.") -> None:
        super().__init__(message)
