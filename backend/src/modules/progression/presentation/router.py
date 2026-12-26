from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import APIRouter, Depends

from src.modules.progression.application.achievement_service import AchievementService
from src.modules.progression.presentation.schemas import AchievementsResponse
from src.shared.domain import UserId

type CurrentUserIdDependency = Callable[..., Awaitable[UserId]]
type AchievementServiceDependency = Callable[..., Awaitable[AchievementService]]


def build_router(
    current_user_id: CurrentUserIdDependency,
    achievement_service: AchievementServiceDependency,
) -> APIRouter:
    """Build the progression routes.

    As for Statistics, the composition root passes in the authentication and
    the service, because only it may connect Progression to the other modules.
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

    return router
