from dataclasses import replace
from datetime import UTC, datetime, time
from uuid import UUID

import pytest

from src.modules.reminders.application.contracts import Learner, NextLesson
from src.modules.reminders.application.reminder_email import render_reminder
from src.modules.reminders.domain import LessonReminder, ReminderSchedule
from src.shared.domain import UserId
from src.shared.language import Language

SITE = "https://cubiland.test"
REMINDER = LessonReminder(
    id=UUID(int=3),
    user_id=UserId.new(),
    schedule=ReminderSchedule.of([5, 1, 3], time(8, 5), "Europe/London"),
    next_at=datetime(2026, 12, 28, 8, 5, tzinfo=UTC),
)
LEARNER = Learner(
    name="Marta",
    last_lesson_at=datetime(2026, 12, 20, tzinfo=UTC),
    next_lesson=NextLesson(
        course_id=UUID(int=1),
        lesson_id=UUID(int=2),
        title="Second layer",
        objective="Insert the four edges of the second layer.",
        course_title="Beginner 3×3×3",
        number=4,
        lesson_count=9,
    ),
    has_lessons_left=True,
    language=Language.ENGLISH,
)


def _reminder(weekdays: list[int], unanswered_count: int = 0) -> LessonReminder:
    return LessonReminder(
        id=REMINDER.id,
        user_id=REMINDER.user_id,
        schedule=ReminderSchedule.of(weekdays, time(18, 0), "UTC"),
        next_at=REMINDER.next_at,
        unanswered_count=unanswered_count,
    )


def test_the_email_names_the_next_lesson_and_how_to_stop() -> None:
    email = render_reminder(SITE, LEARNER, REMINDER)

    assert email.subject == "Your next lesson: Second layer"
    assert email.body == (
        "Hi Marta,\n\n"
        "Your next lesson is Second layer, lesson 4 of 9 in Beginner 3×3×3. Insert "
        "the four edges of the second layer.\n\n"
        "Go on here:\n"
        f"{SITE}/courses/{UUID(int=1)}/lessons/{UUID(int=2)}\n\n"
        "You asked for this email on Monday, Wednesday and Friday at 08:05. Change "
        f"that on your account page:\n{SITE}/account\n\n"
        f"Stop the reminders:\n{SITE}/stop-reminders?code={UUID(int=3)}"
    )
    assert email.unsubscribe_url == (
        f"{SITE}/api/v1/learning/reminder/stop?code={UUID(int=3)}"
    )


def test_a_new_user_still_chooses_a_course() -> None:
    learner = Learner(
        name="Marta",
        last_lesson_at=None,
        next_lesson=None,
        has_lessons_left=True,
        language=Language.ENGLISH,
    )
    email = render_reminder(SITE, learner, REMINDER)

    assert email.subject == "Time for a lesson"
    assert f"Choose a course:\n{SITE}/courses\n" in email.body


@pytest.mark.parametrize(
    ("weekdays", "text"),
    [
        ([2], "on Tuesday at 18:00"),
        ([7, 6], "on Saturday and Sunday at 18:00"),
        ([1, 2, 3, 4, 5, 6, 7], "every day at 18:00"),
    ],
)
def test_the_email_says_when_it_comes(weekdays: list[int], text: str) -> None:
    assert text in render_reminder(SITE, LEARNER, _reminder(weekdays)).body


def test_the_last_email_says_that_it_is_the_last() -> None:
    body = render_reminder(SITE, LEARNER, _reminder([2], unanswered_count=4)).body

    assert "This is the last reminder, because there was no lesson after the 4" in body
    assert "stop-reminders" not in body


@pytest.mark.parametrize("language", Language)
def test_every_language_leads_to_the_lesson_and_out(language: Language) -> None:
    email = render_reminder(SITE, replace(LEARNER, language=language), REMINDER)

    assert "Second layer" in email.subject
    for path in [f"courses/{UUID(int=1)}/lessons/{UUID(int=2)}", "stop-reminders?code"]:
        assert f"{SITE}/{path}" in email.body
