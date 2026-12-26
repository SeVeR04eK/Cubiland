from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum


class CaseSet(StrEnum):
    PLL = "PLL"
    OLL = "OLL"


@dataclass(frozen=True, slots=True)
class CourseActivity:
    lesson_count: int
    # Oldest first.
    completed_at: Sequence[datetime]


@dataclass(frozen=True, slots=True, kw_only=True)
class Activity:
    """What a user has done, as far as the achievements ask about it.

    What has not happened yet is missing from the mappings.
    """

    solve_count: int
    best_solve_ms: int | None
    # When the user had saved this many solves.
    solves_reached_at: Mapping[int, datetime]
    # When a solve was below this many milliseconds for the first time.
    times_beaten_at: Mapping[int, datetime]
    beginner_course: CourseActivity
    # Of the best "Name the case", and when it was finished.
    named_cases: int
    named_cases_at: datetime | None
    # When each case was timed for the first time, oldest first.
    cases_timed_at: Mapping[CaseSet, Sequence[datetime]]
