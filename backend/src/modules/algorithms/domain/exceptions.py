class AlgorithmsDomainError(Exception):
    """Base class for Algorithms domain failures."""


class InvalidAlgorithmAttemptError(AlgorithmsDomainError):
    """Raised when an attempt is built with an invalid value."""


class InvalidCaseMarkError(AlgorithmsDomainError):
    """Raised when a mark is built with an invalid value."""


class InvalidChosenAlgorithmError(AlgorithmsDomainError):
    """Raised when a choice is built with an invalid value."""
