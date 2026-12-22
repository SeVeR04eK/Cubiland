from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.learning.domain import CourseContentRepository


class CourseImportUnitOfWork(Protocol):
    """Course content and the transaction that an import changes it in."""

    content: CourseContentRepository

    def transaction(self) -> AbstractAsyncContextManager[CourseImportUnitOfWork]: ...
