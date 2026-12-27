"""The email that reminds of a lesson, in every language."""

from typing import assert_never
from urllib.parse import urlencode

from src.modules.reminders.application.contracts import Learner, ReminderEmail
from src.modules.reminders.application.reminder_email.base import ReminderTexts
from src.modules.reminders.application.reminder_email.english import (
    EnglishReminderTexts,
)
from src.modules.reminders.domain import MAX_UNANSWERED, LessonReminder
from src.shared.language import Language


def render_reminder(
    frontend_url: str, learner: Learner, reminder: LessonReminder
) -> ReminderEmail:
    texts = _texts_in(learner.language)
    code = urlencode({"code": str(reminder.id)})
    account_url = f"{frontend_url}/account"
    if lesson := learner.next_lesson:
        subject, text = texts.next_lesson(
            lesson,
            f"{frontend_url}/courses/{lesson.course_id}/lessons/{lesson.lesson_id}",
        )
    else:
        subject, text = texts.choose_course(f"{frontend_url}/courses")
    why = (
        texts.last_one(MAX_UNANSWERED - 1, account_url)
        if reminder.is_last
        else texts.how_to_stop(
            reminder.schedule, account_url, f"{frontend_url}/stop-reminders?{code}"
        )
    )
    return ReminderEmail(
        subject=subject,
        body=f"{texts.greeting(learner.name)}\n\n{text}\n\n{why}",
        unsubscribe_url=f"{frontend_url}/api/v1/learning/reminder/stop?{code}",
    )


def _texts_in(language: Language) -> ReminderTexts:
    match language:
        case Language.ENGLISH:
            return EnglishReminderTexts()
        case _:
            assert_never(language)
