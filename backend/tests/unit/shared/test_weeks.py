from datetime import UTC, date, datetime, timedelta, timezone

import pytest

from src.shared.domain import end_of, start_of, week_of

MONDAY = date(2026, 12, 21)


@pytest.mark.parametrize(
    ("moment", "week"),
    [
        (datetime(2026, 12, 21, tzinfo=UTC), MONDAY),
        (datetime(2026, 12, 27, 23, 59, 59, tzinfo=UTC), MONDAY),
        (datetime(2026, 12, 28, tzinfo=UTC), date(2026, 12, 28)),
        # In UTC it is still Sunday.
        (datetime(2026, 12, 28, 1, tzinfo=timezone(timedelta(hours=2))), MONDAY),
        # A week can have days of two years.
        (datetime(2027, 1, 3, tzinfo=UTC), date(2026, 12, 28)),
    ],
)
def test_a_week_is_named_after_its_monday(moment: datetime, week: date) -> None:
    assert week_of(moment) == week


def test_a_week_ends_where_the_next_one_begins() -> None:
    assert start_of(MONDAY) == datetime(2026, 12, 21, tzinfo=UTC)
    assert end_of(MONDAY) == datetime(2026, 12, 28, tzinfo=UTC)
