from datetime import datetime
from typing import Self

from pydantic import BaseModel, Field

from src.modules.progression.application.achievement_service import (
    AchievementStatus,
    UserAchievements,
)
from src.modules.progression.domain import LEVELS, Achievement, Unit


class LevelResponse(BaseModel):
    level: int
    starts_at: int = Field(description="The stars that this level takes to begin.")
    stars_per_sticker: int = Field(
        description="A level has nine stickers. Each one takes this many stars."
    )


class AchievementResponse(BaseModel):
    achievement: Achievement
    stars: int
    earned_at: datetime | None = Field(
        description="Null while the user does not have the achievement."
    )
    unit: Unit
    current: int | None = Field(
        description="Null for MILLISECONDS without any solve that has a time."
    )
    target: int = Field(description="To be reached, or for MILLISECONDS to be beaten.")

    @classmethod
    def from_status(cls, status: AchievementStatus) -> Self:
        return cls(
            achievement=status.achievement,
            stars=status.stars,
            earned_at=status.earned_at,
            unit=status.unit,
            current=status.current,
            target=status.target,
        )


class AchievementsResponse(BaseModel):
    stars: int
    level: int
    levels: list[LevelResponse]
    items: list[AchievementResponse]

    @classmethod
    def from_achievements(cls, achievements: UserAchievements) -> Self:
        return cls(
            stars=achievements.stars,
            level=achievements.level.number,
            levels=[
                LevelResponse(
                    level=level.number,
                    starts_at=level.starts_at,
                    stars_per_sticker=level.stars_per_sticker,
                )
                for level in LEVELS
            ],
            items=[
                AchievementResponse.from_status(status)
                for status in achievements.achievements
            ],
        )
