from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import pytest

from src.modules.learning.domain import (
    CourseProgress,
    InvalidLessonProgressError,
    LessonProgressStatus,
    UserLessonProgress,
)
from src.shared.domain import UserId

NOW = datetime(2026, 12, 23, 12, tzinfo=UTC)
LATER = NOW + timedelta(minutes=1)
NOT_STARTED, IN_PROGRESS, COMPLETED = LessonProgressStatus


def _started(**changes: Any) -> UserLessonProgress:
    values: dict[str, Any] = {
        "id": uuid4(),
        "user_id": UserId.new(),
        "lesson_id": uuid4(),
        "status": IN_PROGRESS,
        "completed_at": None,
        "created_at": NOW,
        "updated_at": NOW,
    }
    return UserLessonProgress(**(values | changes))


def test_completion_records_when_it_happened() -> None:
    started = _started()

    completed = started.completed(LATER)

    assert completed == _started(
        id=started.id,
        user_id=started.user_id,
        lesson_id=started.lesson_id,
        status=COMPLETED,
        completed_at=LATER,
        updated_at=LATER,
    )


def test_completing_again_keeps_the_first_completion() -> None:
    completed = _started().completed(NOW)

    assert completed.completed(LATER) == completed


def test_completion_does_not_move_updated_at_backwards() -> None:
    completed = _started().completed(NOW - timedelta(minutes=1))

    assert completed.updated_at == completed.completed_at == NOW


@pytest.mark.parametrize(
    "changes",
    [{"status": NOT_STARTED}, {"status": COMPLETED}, {"completed_at": NOW}],
)
def test_contradictory_progress_is_rejected(changes: dict[str, Any]) -> None:
    with pytest.raises(InvalidLessonProgressError):
        _started(**changes)


@pytest.mark.parametrize(
    ("statuses", "completed", "next_index", "locked"),
    [
        ([NOT_STARTED, NOT_STARTED, NOT_STARTED], 0, 0, [False, True, True]),
        ([IN_PROGRESS, NOT_STARTED], 0, 0, [False, True]),
        ([COMPLETED, NOT_STARTED, NOT_STARTED], 1, 1, [False, False, True]),
        # The first lesson was added after the user had reached the third one.
        ([NOT_STARTED, COMPLETED, IN_PROGRESS], 1, 0, [False, False, True]),
        ([COMPLETED, COMPLETED], 2, None, [False, False]),
        ([], 0, None, []),
    ],
)
def test_lessons_are_unlocked_one_by_one(
    statuses: list[LessonProgressStatus],
    completed: int,
    next_index: int | None,
    locked: list[bool],
) -> None:
    lesson_ids = [uuid4() for _ in statuses]
    records = [
        _started(
            lesson_id=lesson_id,
            status=status,
            completed_at=NOW if status is COMPLETED else None,
        )
        for lesson_id, status in zip(lesson_ids, statuses, strict=True)
        if status is not NOT_STARTED
    ]

    progress = CourseProgress.from_records(uuid4(), lesson_ids, records)

    assert [lesson.lesson_id for lesson in progress.lessons] == lesson_ids
    assert [lesson.status for lesson in progress.lessons] == statuses
    assert [lesson.is_locked for lesson in progress.lessons] == locked
    assert progress.completed_lesson_count == completed
    expected = None if next_index is None else lesson_ids[next_index]
    assert progress.next_lesson_id == expected


def test_course_progress_says_when_each_lesson_was_started_and_completed() -> None:
    completed = _started().completed(LATER)
    started = _started(created_at=LATER, updated_at=LATER)
    lesson_ids = [completed.lesson_id, started.lesson_id, uuid4()]

    progress = CourseProgress.from_records(uuid4(), lesson_ids, [started, completed])

    times = [(lesson.started_at, lesson.completed_at) for lesson in progress.lessons]
    assert times == [(NOW, LATER), (LATER, None), (None, None)]
