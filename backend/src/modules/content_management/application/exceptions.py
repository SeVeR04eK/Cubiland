from collections.abc import Sequence


class InvalidCourseFilesError(Exception):
    """Raised with every problem found, so authors can fix them in one go."""

    def __init__(self, problems: Sequence[str]) -> None:
        super().__init__("\n".join(problems))
        self.problems = tuple(problems)
