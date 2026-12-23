from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.learning.domain import (
    PublishedCourseRepository,
    UserLessonProgressRepository,
)


class LearningUnitOfWork(Protocol):
    """Learning repositories that share one database transaction.

    Reads may use the repositories directly. Writes run inside
    ``transaction()``, which commits when the block exits normally and rolls
    back when it raises.
    """

    courses: PublishedCourseRepository
    progress: UserLessonProgressRepository

    def transaction(self) -> AbstractAsyncContextManager[LearningUnitOfWork]: ...
