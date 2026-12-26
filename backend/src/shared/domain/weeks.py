from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta


@dataclass(frozen=True, slots=True, kw_only=True)
class WeekCount:
    """How often something happened in one week."""

    week: date
    count: int
    # When it had happened this many times. What was not reached is missing.
    reached_at: Mapping[int, datetime]


def week_of(moment: datetime) -> date:
    """A week is named after its Monday. It begins there at midnight in UTC."""
    day = moment.astimezone(UTC).date()
    return day - timedelta(days=day.weekday())


def start_of(week: date) -> datetime:
    return datetime.combine(week, time(), UTC)


def end_of(week: date) -> datetime:
    """The first moment that is not part of the week any more."""
    return start_of(week + timedelta(weeks=1))
