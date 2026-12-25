from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.exceptions import RequestValidationError

from src.modules.practice.application.drill_result_service import (
    DrillResultService,
    NewDrillResult,
)
from src.modules.practice.application.exceptions import DrillResultIdUnavailableError
from src.modules.practice.domain import PracticeDomainError
from src.modules.practice.presentation.dependencies import get_drill_result_service
from src.modules.practice.presentation.schemas import (
    DrillResultResponse,
    LatestDrillResultsResponse,
    SaveDrillResultRequest,
)
from src.shared.domain import UserId

type CurrentUserIdDependency = Callable[..., Awaitable[UserId]]
type Results = Annotated[DrillResultService, Depends(get_drill_result_service)]


def build_router(current_user_id: CurrentUserIdDependency) -> APIRouter:
    """Build the practice routes around the caller's authentication.

    As in Solving, the composition root passes in ``current_user_id``, a
    dependency that authenticates the request and returns the caller's id.
    """
    router = APIRouter(prefix="/practice", tags=["practice"])

    @router.post(
        "/results",
        status_code=status.HTTP_201_CREATED,
        responses={200: {"description": "The result had already been saved."}},
    )
    async def save_drill_result(
        body: SaveDrillResultRequest,
        response: Response,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Results,
    ) -> DrillResultResponse:
        try:
            saved = await service.save_result(
                user_id, NewDrillResult(**body.model_dump())
            )
        except DrillResultIdUnavailableError:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
        except PracticeDomainError as error:
            # What a drill measures depends on the drill, so the schema cannot
            # check it. Rendered in the shape of the schema's own errors.
            raise RequestValidationError(
                [{"type": "value_error", "loc": ("body", "drill"), "msg": str(error)}]
            ) from None
        if not saved.created:
            response.status_code = status.HTTP_200_OK
        return DrillResultResponse.from_result(saved.result)

    @router.get(
        "/results/latest",
        description="The newest result of each drill the user has finished.",
    )
    async def list_latest_drill_results(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Results,
    ) -> LatestDrillResultsResponse:
        results = await service.list_latest(user_id)
        return LatestDrillResultsResponse(
            items=[DrillResultResponse.from_result(result) for result in results]
        )

    return router
