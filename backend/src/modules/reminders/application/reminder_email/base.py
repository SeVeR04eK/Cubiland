from abc import ABC, abstractmethod

from src.modules.reminders.application.contracts import NextLesson
from src.modules.reminders.domain import ReminderSchedule


class ReminderTexts(ABC):
    """What a reminder says in one language."""

    @abstractmethod
    def greeting(self, name: str) -> str: ...

    @abstractmethod
    def next_lesson(self, lesson: NextLesson, lesson_url: str) -> tuple[str, str]:
        """Return the subject and the text."""

    @abstractmethod
    def choose_course(self, courses_url: str) -> tuple[str, str]:
        """Return the subject and the text for a user without a course."""

    @abstractmethod
    def how_to_stop(
        self, schedule: ReminderSchedule, account_url: str, stop_url: str
    ) -> str: ...

    @abstractmethod
    def last_one(self, unanswered_before: int, account_url: str) -> str: ...
