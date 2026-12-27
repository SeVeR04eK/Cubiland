"""What the reminders need from other modules."""

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from uuid import UUID

from src.shared.domain import UserId
from src.shared.language import Language


@dataclass(frozen=True, slots=True, kw_only=True)
class NextLesson:
    course_id: UUID
    lesson_id: UUID
    title: str
    objective: str
    course_title: str
    # Its place in the course.
    number: int
    lesson_count: int


@dataclass(frozen=True, slots=True, kw_only=True)
class Learner:
    name: str
    last_lesson_at: datetime | None
    # None before the first lesson, because they still have to choose a course.
    next_lesson: NextLesson | None
    has_lessons_left: bool
    language: Language


class Learners(Protocol):
    async def find(self, user_id: UserId) -> Learner | None:
        """None for an account that gets no emails."""
        ...


@dataclass(frozen=True, slots=True)
class ReminderEmail:
    subject: str
    body: str
    # Where a mail program can stop the reminders without opening a page.
    unsubscribe_url: str


class ReminderEmails(Protocol):
    async def queue(self, user_id: UserId, email: ReminderEmail) -> None:
        """Add the email to the outbox, in the transaction that is open."""
        ...
