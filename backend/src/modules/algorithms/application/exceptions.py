class AttemptIdUnavailableError(Exception):
    """Raised when the id sent for a new attempt is already used for another one."""

    def __init__(self, message: str = "The attempt id is not available.") -> None:
        super().__init__(message)
