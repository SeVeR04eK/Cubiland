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
    """Learning repositories sharing one AsyncSession and its transaction.

    Like User Profiles' unit of work, ``transaction()`` joins the transaction
    that the authentication reads began on the request's session, instead of
    calling ``session.begin()``, which would refuse to start a second one.
    """

    courses: PublishedCourseRepository
    progress: UserLessonProgressRepository

    def __init__(self, session: AsyncSession) -> None:
        self.courses = SqlAlchemyPublishedCourseRepository(session)
        self.progress = SqlAlchemyUserLessonProgressRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[LearningUnitOfWork]:
        # BaseException also covers a cancelled request and a failed commit.
        try:
            yield self
            await self._session.commit()
        except BaseException:
            await self._session.rollback()
            raise
