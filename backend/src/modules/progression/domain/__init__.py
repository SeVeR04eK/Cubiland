"""Framework-independent Progression domain model."""

from src.modules.progression.domain.achievements import (
    ACHIEVEMENTS,
    SOLVE_COUNTS,
    SOLVE_LIMITS_MS,
    Achievement,
    AchievementRule,
    Progress,
    Unit,
)
from src.modules.progression.domain.activity import Activity, CaseSet, CourseActivity
from src.modules.progression.domain.exceptions import (
    InvalidGoalError,
    ProgressionDomainError,
)
from src.modules.progression.domain.goals import Goal, GoalKind
from src.modules.progression.domain.levels import LEVELS, Level, level_at
from src.modules.progression.domain.repositories import (
    AchievementAward,
    AchievementAwardRepository,
    GoalRepository,
)

__all__ = [
    "ACHIEVEMENTS",
    "LEVELS",
    "SOLVE_COUNTS",
    "SOLVE_LIMITS_MS",
    "Achievement",
    "AchievementAward",
    "AchievementAwardRepository",
    "AchievementRule",
    "Activity",
    "CaseSet",
    "CourseActivity",
    "Goal",
    "GoalKind",
    "GoalRepository",
    "InvalidGoalError",
    "Level",
    "Progress",
    "ProgressionDomainError",
    "Unit",
    "level_at",
]
