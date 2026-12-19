class UserProfileNotFoundError(Exception):
    """Raised when the authenticated account has no profile."""

    def __init__(self, message: str = "User profile was not found.") -> None:
        super().__init__(message)
