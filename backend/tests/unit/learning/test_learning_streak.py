from datetime import UTC, datetime, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest

from src.modules.learning.domain import (
    LearningStreak,
    LessonProgressStatus,
    UserLessonProgress,
)
from src.shared.domain import UserId

NOW = datetime(2026, 12, 24, 12, tzinfo=UTC)
BERLIN = ZoneInfo("Europe/Berlin")


def _progress(
    started_at: datetime, completed_at: datetime | None = None
) -> UserLessonProgress:
    started = UserLessonProgress(
        id=uuid4(),
        user_id=UserId.new(),
        lesson_id=uuid4(),
        status=LessonProgressStatus.IN_PROGRESS,
        completed_at=None,
        created_at=started_at,
        updated_at=started_at,
    )
    return started if completed_at is None else started.completed(completed_at)


@pytest.mark.parametrize(
    ("days_ago", "expected"),
    [
        ([], LearningStreak(0, includes_today=False)),
        ([0], LearningStreak(1, includes_today=True)),
        ([0, 1, 2], LearningStreak(3, includes_today=True)),
        # Two lessons on one day are one day.
        ([0, 0, 1], LearningStreak(2, includes_today=True)),
        # Not lost yet: today is not over.
        ([1, 2], LearningStreak(2, includes_today=False)),
        ([2, 3], LearningStreak(0, includes_today=False)),
        # Only the days since the last gap count.
        ([0, 1, 3, 4, 5], LearningStreak(2, includes_today=True)),
    ],
)
def test_streak_counts_the_days_in_a_row(
    days_ago: list[int], expected: LearningStreak
) -> None:
    records = [_progress(NOW - timedelta(days=days)) for days in days_ago]

    assert LearningStreak.from_records(records, NOW, UTC) == expected


def test_starting_and_completing_a_lesson_both_count() -> None:
    record = _progress(NOW - timedelta(days=1), completed_at=NOW)

    streak = LearningStreak.from_records([record], NOW, UTC)

    assert streak == LearningStreak(2, includes_today=True)


def test_time_zone_decides_when_a_day_begins() -> None:
    # 23:30 on 23 December in UTC, but already 00:30 on the 24th in Berlin.
    records = [_progress(datetime(2026, 12, 23, 23, 30, tzinfo=UTC))]

    in_utc = LearningStreak.from_records(records, NOW, UTC)
    in_berlin = LearningStreak.from_records(records, NOW, BERLIN)

    assert in_utc == LearningStreak(1, includes_today=False)
    assert in_berlin == LearningStreak(1, includes_today=True)


def test_day_with_a_clock_change_is_one_day() -> None:
    # In Berlin 25 October 2026 has 25 hours. These are half an hour after it
    # began, half an hour before it ended, and half an hour into the next day.
    moments = [
        datetime(2026, 10, 24, 22, 30, tzinfo=UTC),
        datetime(2026, 10, 25, 22, 30, tzinfo=UTC),
        datetime(2026, 10, 25, 23, 30, tzinfo=UTC),
    ]
    records = [_progress(moment) for moment in moments]

    streak = LearningStreak.from_records(records, moments[-1], BERLIN)

    assert streak == LearningStreak(2, includes_today=True)
