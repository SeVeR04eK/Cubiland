from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from typing import ClassVar, Protocol

from src.modules.progression.domain.activity import Activity, CaseSet


class Achievement(StrEnum):
    """Stored with the user, so a value never changes its meaning."""

    FIRST_SOLVE = "FIRST_SOLVE"
    OFF_THE_GROUND = "OFF_THE_GROUND"
    SUB_60 = "SUB_60"
    CENTURY = "CENTURY"
    SHARP_EYE = "SHARP_EYE"
    SUB_30 = "SUB_30"
    PLL_COMPLETE = "PLL_COMPLETE"
    FIVE_HUNDRED = "FIVE_HUNDRED"
    BEGINNER_GRADUATE = "BEGINNER_GRADUATE"
    SUB_20 = "SUB_20"
    OLL_COMPLETE = "OLL_COMPLETE"
    THOUSAND = "THOUSAND"
    SUB_15 = "SUB_15"
    SUB_10 = "SUB_10"


class Unit(StrEnum):
    """What the numbers of a progress count."""

    SOLVES = "SOLVES"
    # The best time so far. It has to get below the target.
    MILLISECONDS = "MILLISECONDS"
    LESSONS = "LESSONS"
    ANSWERS = "ANSWERS"
    CASES = "CASES"


@dataclass(frozen=True, slots=True)
class Progress:
    # None without any solve that has a time.
    current: int | None
    target: int
    # None until the target is reached.
    reached_at: datetime | None


class Goal(Protocol):
    unit: ClassVar[Unit]

    def progress(self, activity: Activity) -> Progress: ...


@dataclass(frozen=True, slots=True)
class SaveSolves:
    count: int
    unit: ClassVar[Unit] = Unit.SOLVES

    def progress(self, activity: Activity) -> Progress:
        reached_at = activity.solves_reached_at.get(self.count)
        return Progress(activity.solve_count, self.count, reached_at)


@dataclass(frozen=True, slots=True)
class SolveUnder:
    limit_ms: int
    unit: ClassVar[Unit] = Unit.MILLISECONDS

    def progress(self, activity: Activity) -> Progress:
        beaten_at = activity.times_beaten_at.get(self.limit_ms)
        return Progress(activity.best_solve_ms, self.limit_ms, beaten_at)


@dataclass(frozen=True, slots=True)
class FinishBeginnerLessons:
    """Lessons are completed in order, so one lesson is always the first."""

    # None stands for all lessons that the course has.
    count: int | None = None
    unit: ClassVar[Unit] = Unit.LESSONS

    def progress(self, activity: Activity) -> Progress:
        course = activity.beginner_course
        target = course.lesson_count if self.count is None else self.count
        return _counted(course.completed_at, target)


@dataclass(frozen=True, slots=True)
class NameCases:
    """Give this many right answers in one "Name the case"."""

    count: int
    unit: ClassVar[Unit] = Unit.ANSWERS

    def progress(self, activity: Activity) -> Progress:
        is_reached = activity.named_cases >= self.count
        reached_at = activity.named_cases_at if is_reached else None
        return Progress(activity.named_cases, self.count, reached_at)


@dataclass(frozen=True, slots=True)
class TimeCases:
    """Time every case of a set at least once."""

    case_set: CaseSet
    count: int
    unit: ClassVar[Unit] = Unit.CASES

    def progress(self, activity: Activity) -> Progress:
        return _counted(activity.cases_timed_at.get(self.case_set, ()), self.count)


def _counted(times: Sequence[datetime], target: int) -> Progress:
    """Progress of something that happened at these times, oldest first."""
    # A course without lessons cannot be finished.
    is_reached = 0 < target <= len(times)
    return Progress(len(times), target, times[target - 1] if is_reached else None)


@dataclass(frozen=True, slots=True)
class AchievementRule:
    achievement: Achievement
    stars: int
    goal: Goal


# All stars together complete the last face, which takes 945. The easiest first.
ACHIEVEMENTS = (
    AchievementRule(Achievement.FIRST_SOLVE, 10, SaveSolves(1)),
    AchievementRule(Achievement.OFF_THE_GROUND, 10, FinishBeginnerLessons(1)),
    AchievementRule(Achievement.SUB_60, 20, SolveUnder(60_000)),
    AchievementRule(Achievement.CENTURY, 30, SaveSolves(100)),
    AchievementRule(Achievement.SHARP_EYE, 30, NameCases(10)),
    AchievementRule(Achievement.SUB_30, 50, SolveUnder(30_000)),
    AchievementRule(Achievement.PLL_COMPLETE, 50, TimeCases(CaseSet.PLL, 21)),
    AchievementRule(Achievement.FIVE_HUNDRED, 60, SaveSolves(500)),
    AchievementRule(Achievement.BEGINNER_GRADUATE, 100, FinishBeginnerLessons()),
    AchievementRule(Achievement.SUB_20, 100, SolveUnder(20_000)),
    AchievementRule(Achievement.OLL_COMPLETE, 100, TimeCases(CaseSet.OLL, 57)),
    AchievementRule(Achievement.THOUSAND, 100, SaveSolves(1_000)),
    AchievementRule(Achievement.SUB_15, 150, SolveUnder(15_000)),
    AchievementRule(Achievement.SUB_10, 200, SolveUnder(10_000)),
)

# What to look for in the solves.
SOLVE_COUNTS = tuple(
    rule.goal.count for rule in ACHIEVEMENTS if isinstance(rule.goal, SaveSolves)
)
SOLVE_LIMITS_MS = tuple(
    rule.goal.limit_ms for rule in ACHIEVEMENTS if isinstance(rule.goal, SolveUnder)
)
