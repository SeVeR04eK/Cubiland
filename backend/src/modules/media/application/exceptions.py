class InvalidImageError(Exception):
    """Raised when uploaded bytes are not an image that Cubiland accepts."""


class MediaNotFoundError(Exception):
    """Raised when there is no such image, or no longer."""


class StorageUnavailableError(Exception):
    """Raised when the object storage is not configured or does not answer."""
