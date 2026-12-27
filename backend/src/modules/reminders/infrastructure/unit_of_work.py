from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.reminders.application.unit_of_work import RemindersUnitOfWork
from src.modules.reminders.domain import LessonReminderRepository
from src.modules.reminders.infrastructure.repositories import (
    SqlAlchemyLessonReminderRepository,
)


class SqlAlchemyRemindersUnitOfWork:
    """The reminders, with one AsyncSession and its transaction."""

    reminders: LessonReminderRepository

    def __init__(self, session: AsyncSession) -> None:
        self.reminders = SqlAlchemyLessonReminderRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[RemindersUnitOfWork]:
        async with self._session.begin():
            yield self
