from dataclasses import dataclass
from datetime import UTC, datetime

from src.modules.progression.application.activity_reader import ActivityReader
from src.modules.progression.application.unit_of_work import ProgressionUnitOfWork
from src.modules.progression.domain import (
    ACHIEVEMENTS,
    Achievement,
    AchievementAward,
    Level,
    Unit,
    level_at,
)
from src.shared.domain import UserId


@dataclass(frozen=True, slots=True, kw_only=True)
class AchievementStatus:
    achievement: Achievement
    stars: int
    # None while the user does not have it.
    earned_at: datetime | None
    unit: Unit
    current: int | None
    target: int


@dataclass(frozen=True, slots=True, kw_only=True)
class UserAchievements:
    stars: int
    level: Level
    achievements: list[AchievementStatus]


class AchievementService:
    """Use cases for the authenticated user's own achievements.

    Callers pass the ``UserId`` they authenticated.
    """

    def __init__(
        self, activity: ActivityReader, unit_of_work: ProgressionUnitOfWork
    ) -> None:
        self._activity = activity
        self._unit_of_work = unit_of_work

    async def list_achievements(self, user_id: UserId) -> UserAchievements:
        """Return every achievement, and store those that are reached by now.

        They follow from what other modules have stored, so those modules need
        not know about them, and what a user did before an achievement existed
        counts too. Once stored, an achievement stays, also when its solve is
        deleted or its course gets more lessons.
        """
        async with self._unit_of_work.transaction() as work:
            activity = await self._activity.read(user_id)
            stored = await work.awards.list_for_user(user_id)
            earned_at = {award.achievement: award.earned_at for award in stored}
            statuses: list[AchievementStatus] = []
            new: list[AchievementAward] = []
            for rule in ACHIEVEMENTS:
                progress = rule.goal.progress(activity)
                if rule.achievement not in earned_at and progress.reached_at:
                    earned_at[rule.achievement] = progress.reached_at
                    new.append(
                        AchievementAward(
                            user_id=user_id,
                            achievement=rule.achievement,
                            earned_at=progress.reached_at,
                            created_at=datetime.now(UTC),
                        )
                    )
                statuses.append(
                    AchievementStatus(
                        achievement=rule.achievement,
                        stars=rule.stars,
                        earned_at=earned_at.get(rule.achievement),
                        unit=rule.goal.unit,
                        current=progress.current,
                        target=progress.target,
                    )
                )
            if new:
                await work.awards.add(new)
        stars = sum(status.stars for status in statuses if status.earned_at)
        return UserAchievements(
            stars=stars, level=level_at(stars), achievements=statuses
        )
