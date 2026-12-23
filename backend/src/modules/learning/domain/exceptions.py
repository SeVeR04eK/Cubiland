class LearningDomainError(Exception):
    """Base class for Learning domain failures."""


class InvalidCourseContentError(LearningDomainError, ValueError):
    """Raised when a course, section or lesson is built with an invalid state.

    It is a ValueError so that code parsing content files can report it at the
    place in the file where it occurred, like any other invalid value.
    """


class InvalidLessonProgressError(LearningDomainError):
    """Raised when a user's lesson progress is built with an invalid state."""
