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
from src.modules.progression.domain.levels import LEVELS, Level, level_at
from src.modules.progression.domain.repositories import (
    AchievementAward,
    AchievementAwardRepository,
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
    "Level",
    "Progress",
    "Unit",
    "level_at",
]
