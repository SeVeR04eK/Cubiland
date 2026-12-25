class AlgorithmsDomainError(Exception):
    """Base class for Algorithms domain failures."""


class InvalidAlgorithmAttemptError(AlgorithmsDomainError):
    """Raised when an attempt is built with an invalid value."""
