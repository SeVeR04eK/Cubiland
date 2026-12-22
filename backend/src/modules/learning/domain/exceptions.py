class LearningDomainError(Exception):
    """Base class for Learning domain failures."""


class InvalidCourseContentError(LearningDomainError):
    """Raised when a course, section or lesson is built with an invalid state."""
