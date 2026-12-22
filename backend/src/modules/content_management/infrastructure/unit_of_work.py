from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.content_management.application.unit_of_work import (
    CourseImportUnitOfWork,
)
from src.modules.learning.domain import CourseContentRepository


class SqlAlchemyCourseImportUnitOfWork:
    """One transaction around the content repository.

    ``content`` must be bound to the same session; the composition root builds
    both, because Learning owns the tables and their repository.
    """

    content: CourseContentRepository

    def __init__(self, session: AsyncSession, content: CourseContentRepository) -> None:
        self.content = content
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[CourseImportUnitOfWork]:
        async with self._session.begin():
            yield self
