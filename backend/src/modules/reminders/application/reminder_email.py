"""The email that reminds of a lesson."""

from urllib.parse import urlencode

from src.modules.reminders.application.contracts import Learner, ReminderEmail
from src.modules.reminders.domain import (
    MAX_UNANSWERED,
    LessonReminder,
    ReminderSchedule,
)

_DAYS = (
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
)


def render_reminder(
    frontend_url: str, learner: Learner, reminder: LessonReminder
) -> ReminderEmail:
    code = urlencode({"code": str(reminder.id)})
    if reminder.is_last:
        why = (
            f"This is the last reminder, because there was no lesson after the "
            f"{MAX_UNANSWERED - 1} before it. You can turn them on again on your "
            f"account page:\n{frontend_url}/account"
        )
    else:
        why = (
            f"You asked for this email {_when(reminder.schedule)}. Change that on your "
            f"account page:\n{frontend_url}/account\n\n"
            f"Stop the reminders:\n{frontend_url}/stop-reminders?{code}"
        )
    subject, lesson = _lesson(frontend_url, learner)
    return ReminderEmail(
        subject=subject,
        body=f"Hi {learner.name},\n\n{lesson}\n\n{why}",
        unsubscribe_url=f"{frontend_url}/api/v1/learning/reminder/stop?{code}",
    )


def _lesson(frontend_url: str, learner: Learner) -> tuple[str, str]:
    lesson = learner.next_lesson
    if lesson is None:
        return (
            "Time for a lesson",
            f"Time for a lesson. Choose a course:\n{frontend_url}/courses",
        )
    return (
        f"Your next lesson: {lesson.title}",
        f"Your next lesson is {lesson.title}, lesson {lesson.number} of "
        f"{lesson.lesson_count} in {lesson.course_title}. {lesson.objective}\n\n"
        f"Go on here:\n"
        f"{frontend_url}/courses/{lesson.course_id}/lessons/{lesson.lesson_id}",
    )


def _when(schedule: ReminderSchedule) -> str:
    """For example "on Monday and Friday at 18:30"."""
    if len(schedule.weekdays) == len(_DAYS):
        days = "every day"
    else:
        *first, last = [_DAYS[day - 1] for day in sorted(schedule.weekdays)]
        days = f"on {', '.join(first)} and {last}" if first else f"on {last}"
    return f"{days} at {schedule.at:%H:%M}"
