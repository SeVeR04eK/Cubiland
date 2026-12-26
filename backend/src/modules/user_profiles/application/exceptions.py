class UserProfileNotFoundError(Exception):
    """Raised when the authenticated account has no profile."""

    def __init__(self, message: str = "User profile was not found.") -> None:
        super().__init__(message)


class InvalidPictureError(Exception):
    """Raised when an uploaded file is not an accepted picture."""


class PicturesUnavailableError(Exception):
    """Raised when pictures cannot be stored, or not at the moment."""
