from dataclasses import replace
from datetime import UTC, datetime, timedelta

import pytest

from src.modules.algorithms.domain import OLL_CASE_IDS, PLL_CASE_IDS
from src.modules.progression.domain import (
    ACHIEVEMENTS,
    SOLVE_COUNTS,
    SOLVE_LIMITS_MS,
    Achievement,
    Activity,
    CaseSet,
    CourseActivity,
    Progress,
)

START = datetime(2026, 12, 1, 12, tzinfo=UTC)
NOTHING = Activity(
    solve_count=0,
    best_solve_ms=None,
    solves_reached_at={},
    times_beaten_at={},
    beginner_course=CourseActivity(9, []),
    named_cases=0,
    named_cases_at=None,
    cases_timed_at={},
)


def _days(count: int) -> list[datetime]:
    return [START + timedelta(days=day) for day in range(count)]


def _progress(achievement: Achievement, activity: Activity) -> Progress:
    rule = next(rule for rule in ACHIEVEMENTS if rule.achievement is achievement)
    return rule.goal.progress(activity)


def test_every_achievement_has_one_rule() -> None:
    assert sorted(rule.achievement for rule in ACHIEVEMENTS) == sorted(Achievement)


def test_nothing_is_reached_at_the_start() -> None:
    for rule in ACHIEVEMENTS:
        assert rule.goal.progress(NOTHING).reached_at is None, rule.achievement


def test_solves_are_searched_for_what_the_rules_ask() -> None:
    assert SOLVE_COUNTS == (1, 100, 500, 1_000)
    assert SOLVE_LIMITS_MS == (60_000, 30_000, 20_000, 15_000, 10_000)


def test_saved_solves_count_up_to_the_target() -> None:
    activity = replace(NOTHING, solve_count=87, solves_reached_at={1: START})

    assert _progress(Achievement.FIRST_SOLVE, activity) == Progress(87, 1, START)
    assert _progress(Achievement.CENTURY, activity) == Progress(87, 100, None)


def test_a_time_has_to_be_beaten() -> None:
    activity = replace(NOTHING, best_solve_ms=58_410, times_beaten_at={60_000: START})

    assert _progress(Achievement.SUB_60, activity) == Progress(58_410, 60_000, START)
    assert _progress(Achievement.SUB_30, activity) == Progress(58_410, 30_000, None)


def test_the_beginner_course_is_finished_with_its_last_lesson() -> None:
    days = _days(9)
    started = replace(NOTHING, beginner_course=CourseActivity(9, days[:2]))
    finished = replace(NOTHING, beginner_course=CourseActivity(9, days))

    first, graduate = Achievement.OFF_THE_GROUND, Achievement.BEGINNER_GRADUATE
    assert _progress(first, started) == Progress(2, 1, days[0])
    assert _progress(graduate, started) == Progress(2, 9, None)
    assert _progress(graduate, finished) == Progress(9, 9, days[-1])


def test_a_course_without_lessons_cannot_be_finished() -> None:
    activity = replace(NOTHING, beginner_course=CourseActivity(0, []))

    assert _progress(Achievement.BEGINNER_GRADUATE, activity).reached_at is None


@pytest.mark.parametrize(("named", "is_reached"), [(9, False), (10, True)])
def test_all_ten_cases_have_to_be_named(named: int, is_reached: bool) -> None:
    activity = replace(NOTHING, named_cases=named, named_cases_at=START)

    progress = _progress(Achievement.SHARP_EYE, activity)

    assert progress == Progress(named, 10, START if is_reached else None)


@pytest.mark.parametrize(
    ("achievement", "case_set", "case_ids"),
    [
        (Achievement.PLL_COMPLETE, CaseSet.PLL, PLL_CASE_IDS),
        (Achievement.OLL_COMPLETE, CaseSet.OLL, OLL_CASE_IDS),
    ],
)
def test_every_case_of_the_set_has_to_be_timed(
    achievement: Achievement, case_set: CaseSet, case_ids: frozenset[str]
) -> None:
    count = len(case_ids)
    days = _days(count)
    almost = replace(NOTHING, cases_timed_at={case_set: days[:-1]})
    complete = replace(NOTHING, cases_timed_at={case_set: days})

    assert _progress(achievement, almost) == Progress(count - 1, count, None)
    assert _progress(achievement, complete) == Progress(count, count, days[-1])
