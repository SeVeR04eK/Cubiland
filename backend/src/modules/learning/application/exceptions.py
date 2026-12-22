class LearningApplicationError(Exception):
    """Base class for Learning use-case failures."""


class ContentNotAvailableError(LearningApplicationError):
    """Raised when content does not exist or is not published.

    The two cases are not told apart, so that callers cannot reveal the
    existence of unpublished content.
    """
