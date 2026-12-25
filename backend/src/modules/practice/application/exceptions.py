class DrillResultIdUnavailableError(Exception):
    """Raised when the id sent for a new result belongs to another user's result."""

    def __init__(self, message: str = "The result id is not available.") -> None:
        super().__init__(message)
