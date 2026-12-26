from collections.abc import Sequence


class ContentNotFoundError(Exception):
    """Raised when a course, section or lesson does not exist."""


class ContentConflictError(Exception):
    """Raised when a change does not fit the content as it is stored now."""


class InvalidCourseFilesError(Exception):
    """Raised with every problem found, so authors can fix them in one go."""

    def __init__(self, problems: Sequence[str]) -> None:
        super().__init__("\n".join(problems))
        self.problems = tuple(problems)
