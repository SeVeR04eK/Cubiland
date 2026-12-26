from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from src.modules.progression.application.achievement_service import AchievementService
from src.modules.progression.application.challenge_service import ChallengeService
from src.modules.progression.application.goal_service import GoalService
from src.modules.progression.domain import GoalKind, InvalidGoalError
from src.modules.progression.presentation.schemas import (
    AchievementsResponse,
    GoalResponse,
    GoalsResponse,
    OwnChallengesResponse,
    SetGoalRequest,
    WeekResponse,
)
from src.shared.domain import UserId, week_of

type CurrentUserIdDependency = Callable[..., Awaitable[UserId]]
type AchievementServiceDependency = Callable[..., Awaitable[AchievementService]]
type GoalServiceDependency = Callable[..., Awaitable[GoalService]]
type ChallengeServiceDependency = Callable[..., Awaitable[ChallengeService]]


def build_router(
    current_user_id: CurrentUserIdDependency,
    achievement_service: AchievementServiceDependency,
    goal_service: GoalServiceDependency,
    challenge_service: ChallengeServiceDependency,
) -> APIRouter:
    """Build the progression routes.

    As for Statistics, the composition root passes in the authentication and
    the services, because only it may connect Progression to the other modules.
    """
    router = APIRouter(prefix="/progression", tags=["progression"])

    @router.get(
        "/achievements",
        description=(
            "Every achievement with the user's progress, the easiest first, and "
            "the stars and the level that the earned ones add up to."
        ),
    )
    async def list_achievements(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[AchievementService, Depends(achievement_service)],
    ) -> AchievementsResponse:
        return AchievementsResponse.from_achievements(
            await service.list_achievements(user_id)
        )

    @router.get(
        "/goals",
        description="The goals that the user has set, with one of each kind at most.",
    )
    async def list_goals(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[GoalService, Depends(goal_service)],
    ) -> GoalsResponse:
        goals = await service.list_goals(user_id)
        return GoalsResponse(
            items=[GoalResponse.model_validate(goal) for goal in goals]
        )

    @router.put("/goals/{kind}", status_code=status.HTTP_204_NO_CONTENT)
    async def set_goal(
        kind: GoalKind,
        body: SetGoalRequest,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[GoalService, Depends(goal_service)],
    ) -> None:
        try:
            await service.set_goal(user_id, kind, body.target)
        except InvalidGoalError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT
            ) from None

    @router.delete(
        "/goals/{kind}",
        status_code=status.HTTP_204_NO_CONTENT,
        description="Repeating it changes nothing.",
    )
    async def remove_goal(
        kind: GoalKind,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[GoalService, Depends(goal_service)],
    ) -> None:
        await service.remove_goal(user_id, kind)

    @router.get(
        "/challenges",
        description="The challenges of this week, which are the same for everyone.",
    )
    async def list_challenges() -> WeekResponse:
        return WeekResponse.of(week_of(datetime.now(UTC)))

    @router.get(
        "/challenges/me",
        description="The same with the user's progress.",
    )
    async def list_own_challenges(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[ChallengeService, Depends(challenge_service)],
    ) -> OwnChallengesResponse:
        return OwnChallengesResponse.from_challenges(await service.get_own(user_id))

    return router
