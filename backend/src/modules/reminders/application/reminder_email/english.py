from src.modules.reminders.application.contracts import NextLesson
from src.modules.reminders.application.reminder_email.base import ReminderTexts
from src.modules.reminders.domain import ReminderSchedule

_DAYS = (
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
)


class EnglishReminderTexts(ReminderTexts):
    def greeting(self, name: str) -> str:
        return f"Hi {name},"

    def next_lesson(self, lesson: NextLesson, lesson_url: str) -> tuple[str, str]:
        return (
            f"Your next lesson: {lesson.title}",
            f"Your next lesson is {lesson.title}, lesson {lesson.number} of "
            f"{lesson.lesson_count} in {lesson.course_title}. {lesson.objective}\n\n"
            f"Go on here:\n{lesson_url}",
        )

    def choose_course(self, courses_url: str) -> tuple[str, str]:
        return (
            "Time for a lesson",
            f"Time for a lesson. Choose a course:\n{courses_url}",
        )

    def how_to_stop(
        self, schedule: ReminderSchedule, account_url: str, stop_url: str
    ) -> str:
        return (
            f"You asked for this email {_when(schedule)}. Change that on your "
            f"account page:\n{account_url}\n\n"
            f"Stop the reminders:\n{stop_url}"
        )

    def last_one(self, unanswered_before: int, account_url: str) -> str:
        return (
            f"This is the last reminder, because there was no lesson after the "
            f"{unanswered_before} before it. You can turn them on again on your "
            f"account page:\n{account_url}"
        )


def _when(schedule: ReminderSchedule) -> str:
    """For example "on Monday and Friday at 18:30"."""
    if len(schedule.weekdays) == len(_DAYS):
        days = "every day"
    else:
        *first, last = [_DAYS[day - 1] for day in sorted(schedule.weekdays)]
        days = f"on {', '.join(first)} and {last}" if first else f"on {last}"
    return f"{days} at {schedule.at:%H:%M}"
