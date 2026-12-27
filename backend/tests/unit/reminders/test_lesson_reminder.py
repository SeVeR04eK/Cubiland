from datetime import UTC, datetime, time, timedelta

import pytest

from src.modules.reminders.domain import (
    MAX_UNANSWERED,
    InvalidReminderError,
    LessonReminder,
    ReminderSchedule,
)
from src.shared.domain import UserId

# A Monday.
NOW = datetime(2026, 12, 28, 12, tzinfo=UTC)


def _schedule(
    *weekdays: int, at: str = "18:30", time_zone: str = "Europe/Warsaw"
) -> ReminderSchedule:
    return ReminderSchedule.of(weekdays, time.fromisoformat(at), time_zone)


@pytest.mark.parametrize(
    ("schedule", "expected"),
    [
        # Later today, in the time zone of the user.
        (_schedule(1), datetime(2026, 12, 28, 17, 30, tzinfo=UTC)),
        # The time of today is over.
        (_schedule(1, at="12:00"), datetime(2027, 1, 4, 11, 0, tzinfo=UTC)),
        (_schedule(3, 5), datetime(2026, 12, 30, 17, 30, tzinfo=UTC)),
        # Tuesday has begun there, so it is still Monday in UTC.
        (
            _schedule(2, at="09:00", time_zone="Pacific/Auckland"),
            datetime(2026, 12, 28, 20, 0, tzinfo=UTC),
        ),
    ],
)
def test_the_next_time_is_on_one_of_the_days(
    schedule: ReminderSchedule, expected: datetime
) -> None:
    assert schedule.next_after(NOW) == expected


def test_the_time_stays_the_same_when_the_clocks_change() -> None:
    every_day = _schedule(1, 2, 3, 4, 5, 6, 7)
    before = datetime(2027, 3, 27, 17, 30, tzinfo=UTC)

    # In Warsaw, summer time begins on 28 March 2027.
    assert every_day.next_after(before) == datetime(2027, 3, 28, 16, 30, tzinfo=UTC)


def test_a_time_that_the_clocks_skip_comes_an_hour_later() -> None:
    sunday = _schedule(7, at="02:30")
    before = datetime(2027, 3, 27, 12, tzinfo=UTC)

    assert sunday.local(sunday.next_after(before)).time() == time(3, 30)


@pytest.mark.parametrize(
    ("weekdays", "at"),
    [((), time(18)), ((0,), time(18)), ((8,), time(18)), ((1,), time(18, 0, 30))],
)
def test_a_schedule_has_days_and_no_seconds(
    weekdays: tuple[int, ...], at: time
) -> None:
    with pytest.raises(InvalidReminderError):
        ReminderSchedule.of(weekdays, at, "UTC")


def test_the_last_email_comes_after_the_others_brought_no_lesson() -> None:
    reminder = LessonReminder.create(UserId.new(), _schedule(1), NOW)
    for _ in range(MAX_UNANSWERED - 1):
        assert not reminder.is_last
        reminder = reminder.sent(reminder.next_at)

    assert reminder.is_last
    assert reminder.last_sent_at is not None
    before = reminder.last_sent_at - timedelta(hours=1)
    assert reminder.answered_by(None).is_last
    assert reminder.answered_by(before).is_last
    assert not reminder.answered_by(reminder.last_sent_at + timedelta(hours=1)).is_last
