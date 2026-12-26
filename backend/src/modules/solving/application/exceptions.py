class SolveNotFoundError(Exception):
    """Raised when the user has no such solve, even if another user has."""

    def __init__(self, message: str = "Solve was not found.") -> None:
        super().__init__(message)


class SolveSessionNotFoundError(Exception):
    """Raised when the user has no such session, even if another user has."""

    def __init__(self, message: str = "Solve session was not found.") -> None:
        super().__init__(message)


class SessionFolderNotFoundError(Exception):
    """Raised when none of the user's sessions is in the folder."""

    def __init__(self, message: str = "Session folder was not found.") -> None:
        super().__init__(message)


class SolveIdUnavailableError(Exception):
    """Raised when the id sent for a new solve belongs to another user's solve."""

    def __init__(self, message: str = "The solve id is not available.") -> None:
        super().__init__(message)
