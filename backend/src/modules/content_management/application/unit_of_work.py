from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.learning.domain import CourseContentRepository


class CourseContentUnitOfWork(Protocol):
    """Course content and the transaction in which it is changed."""

    content: CourseContentRepository

    def transaction(self) -> AbstractAsyncContextManager[CourseContentUnitOfWork]: ...
