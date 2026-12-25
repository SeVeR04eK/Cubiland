from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.learning.application.unit_of_work import LearningUnitOfWork
from src.modules.learning.domain import (
    PublishedCourseRepository,
    UserLessonProgressRepository,
)
from src.modules.learning.infrastructure.repositories import (
    SqlAlchemyPublishedCourseRepository,
    SqlAlchemyUserLessonProgressRepository,
)


class SqlAlchemyLearningUnitOfWork:
    """Learning repositories sharing one AsyncSession and its transaction."""

    courses: PublishedCourseRepository
    progress: UserLessonProgressRepository

    def __init__(self, session: AsyncSession) -> None:
        self.courses = SqlAlchemyPublishedCourseRepository(session)
        self.progress = SqlAlchemyUserLessonProgressRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[LearningUnitOfWork]:
        async with self._session.begin():
            yield self
