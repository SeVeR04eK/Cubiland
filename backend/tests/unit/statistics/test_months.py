from datetime import UTC, datetime
from zoneinfo import ZoneInfo

import pytest

from src.modules.statistics.domain import month_starts


def test_months_go_back_over_the_year() -> None:
    now = datetime(2026, 2, 14, 12, tzinfo=UTC)

    assert month_starts(now, UTC, 4) == [
        datetime(2025, 11, 1, tzinfo=UTC),
        datetime(2025, 12, 1, tzinfo=UTC),
        datetime(2026, 1, 1, tzinfo=UTC),
        datetime(2026, 2, 1, tzinfo=UTC),
    ]


@pytest.mark.parametrize(
    ("time_zone", "start"),
    [
        ("Europe/Warsaw", datetime(2026, 12, 31, 23, tzinfo=UTC)),
        ("America/New_York", datetime(2026, 12, 1, 5, tzinfo=UTC)),
    ],
)
def test_time_zone_decides_which_month_it_is(time_zone: str, start: datetime) -> None:
    now = datetime(2026, 12, 31, 23, 30, tzinfo=UTC)

    assert month_starts(now, ZoneInfo(time_zone), 1) == [start]


def test_every_month_has_its_own_offset() -> None:
    now = datetime(2026, 4, 1, 12, tzinfo=UTC)

    starts = month_starts(now, ZoneInfo("Europe/Warsaw"), 2)

    assert [start.astimezone(UTC) for start in starts] == [
        datetime(2026, 2, 28, 23, tzinfo=UTC),
        datetime(2026, 3, 31, 22, tzinfo=UTC),
    ]
