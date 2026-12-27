from datetime import date, datetime
from typing import Self

from pydantic import BaseModel, ConfigDict, Field, StrictInt

from src.modules.progression.application.achievement_service import (
    AchievementStatus,
    UserAchievements,
)
from src.modules.progression.application.challenge_service import OwnChallenges
from src.modules.progression.domain import (
    LEVELS,
    Achievement,
    ChallengeKind,
    GoalKind,
    Unit,
    challenges_of,
)
from src.shared.domain import end_of, start_of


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


class SetGoalRequest(BaseModel):
    # A misspelt field must not be dropped silently.
    model_config = ConfigDict(extra="forbid")

    target: StrictInt = Field(
        ge=1,
        description=(
            "The time in milliseconds that a result has to be faster than, at most "
            "24 hours; for SOLVES_A_DAY the number of solves, at most 1,000."
        ),
    )


class GoalResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    kind: GoalKind
    target: int
    set_at: datetime


class GoalsResponse(BaseModel):
    items: list[GoalResponse]


class ChallengeResponse(BaseModel):
    kind: ChallengeKind
    target: int


class WeekResponse(BaseModel):
    starts_at: datetime
    ends_at: datetime = Field(
        description="The first moment of the next week, which brings new challenges."
    )
    items: list[ChallengeResponse]

    @classmethod
    def of(cls, week: date) -> WeekResponse:
        return cls(
            starts_at=start_of(week),
            ends_at=end_of(week),
            items=[
                ChallengeResponse(kind=challenge.kind, target=challenge.target)
                for challenge in challenges_of(week)
            ],
        )


class OwnChallengeResponse(ChallengeResponse):
    current: int = Field(description="Can be more than the target.")
    completed_at: datetime | None
    is_locked: bool = Field(
        description="Whether it needs Premium, which the user does not have."
    )


class OwnChallengesResponse(BaseModel):
    starts_at: datetime
    ends_at: datetime
    items: list[OwnChallengeResponse]
    completed_count: int = Field(description="The challenges completed in any week.")

    @classmethod
    def from_challenges(cls, own: OwnChallenges) -> OwnChallengesResponse:
        return cls(
            starts_at=start_of(own.week),
            ends_at=end_of(own.week),
            items=[
                OwnChallengeResponse(
                    kind=status.challenge.kind,
                    target=status.challenge.target,
                    current=status.current,
                    completed_at=status.completed_at,
                    is_locked=status.is_locked,
                )
                for status in own.challenges
            ],
            completed_count=own.completed_count,
        )
