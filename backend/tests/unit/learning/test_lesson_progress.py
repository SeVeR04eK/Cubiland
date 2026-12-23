from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import pytest

from src.modules.learning.application.progress_service import (
    CourseProgress,
    LessonProgress,
)
from src.modules.learning.domain import (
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
    ("statuses", "completed", "next_index"),
    [
        ([NOT_STARTED, NOT_STARTED], 0, 0),
        ([COMPLETED, NOT_STARTED, IN_PROGRESS], 1, 1),
        ([IN_PROGRESS, COMPLETED], 1, 0),
        ([COMPLETED, COMPLETED], 2, None),
        ([], 0, None),
    ],
)
def test_course_continues_with_its_first_unfinished_lesson(
    statuses: list[LessonProgressStatus], completed: int, next_index: int | None
) -> None:
    lessons = [LessonProgress(uuid4(), status, None) for status in statuses]

    progress = CourseProgress(uuid4(), lessons)

    assert progress.completed_lesson_count == completed
    expected = None if next_index is None else lessons[next_index].lesson_id
    assert progress.next_lesson_id == expected
