from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.reminders.domain import LessonReminderRepository


class RemindersUnitOfWork(Protocol):
    reminders: LessonReminderRepository

    def transaction(self) -> AbstractAsyncContextManager[RemindersUnitOfWork]: ...
