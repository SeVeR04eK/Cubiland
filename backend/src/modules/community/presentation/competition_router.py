from collections.abc import Awaitable, Callable
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status

from src.modules.community.application.competition_service import CompetitionService
from src.modules.community.application.exceptions import (
    CompetitionNotFoundError,
    CompetitionOverError,
    SolveOutOfOrderError,
)
from src.modules.community.presentation.competition_schemas import (
    CompetitionResultsResponse,
    CompetitionSolveRequest,
    OwnCompetitionResponse,
)
from src.shared.domain import UserId


def build_competition_router(
    current_user_id: Callable[..., Awaitable[UserId]],
    competition_service: Callable[..., Awaitable[CompetitionService]],
) -> APIRouter:
    router = APIRouter(prefix="/competition", tags=["community"])
    type Competitions = Annotated[CompetitionService, Depends(competition_service)]
    type User = Annotated[UserId, Depends(current_user_id)]

    @router.get("/results")
    async def list_competition_results(
        competitions: Competitions,
        week: Annotated[
            date | None, Query(description="A Monday. Defaults to this week.")
        ] = None,
    ) -> CompetitionResultsResponse:
        """The first hundred places, the best average first."""
        try:
            results = await competitions.list_results(week)
        except CompetitionNotFoundError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        return CompetitionResultsResponse.from_results(results)

    @router.get("/me")
    async def get_own_competition(
        user_id: User, competitions: Competitions
    ) -> OwnCompetitionResponse:
        """What the user has solved this week, and the next cube."""
        return OwnCompetitionResponse.from_own(await competitions.get_own(user_id))

    @router.post("/me/solves")
    async def add_competition_solve(
        body: CompetitionSolveRequest, user_id: User, competitions: Competitions
    ) -> OwnCompetitionResponse:
        """Save the solve of the current cube. It cannot be changed afterwards."""
        try:
            own = await competitions.add_solve(
                user_id, week=body.week, number=body.number, solve=body.to_solve()
            )
        except CompetitionOverError:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The competition of this week is over.",
            ) from None
        except SolveOutOfOrderError:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This is not the solve to be done now.",
            ) from None
        return OwnCompetitionResponse.from_own(own)

    return router
