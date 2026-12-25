from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status

from src.modules.algorithms.application.attempt_service import AttemptService
from src.modules.algorithms.application.exceptions import AttemptIdUnavailableError
from src.modules.algorithms.domain import CASE_IDS
from src.modules.algorithms.presentation.dependencies import get_attempt_service
from src.modules.algorithms.presentation.schemas import (
    AttemptResponse,
    BestTimeResponse,
    BestTimesResponse,
    CaseAttemptsResponse,
    SaveAttemptRequest,
)
from src.shared.domain import UserId


def _known_case(
    case_id: Annotated[
        str, Path(description="A case of the last layer, such as pll-t or oll-27.")
    ],
) -> str:
    if case_id not in CASE_IDS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    return case_id


type CurrentUserIdDependency = Callable[..., Awaitable[UserId]]
type Attempts = Annotated[AttemptService, Depends(get_attempt_service)]
type CaseId = Annotated[str, Depends(_known_case)]


def build_router(current_user_id: CurrentUserIdDependency) -> APIRouter:
    """Build the algorithm routes around the caller's authentication.

    As in Solving, the composition root passes in ``current_user_id``, a
    dependency that authenticates the request and returns the caller's id.
    """
    router = APIRouter(prefix="/algorithms", tags=["algorithms"])

    @router.get(
        "/best-times",
        description="The best time of every case the user has tried.",
    )
    async def list_best_times(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Attempts,
    ) -> BestTimesResponse:
        records = await service.list_records(user_id)
        return BestTimesResponse(
            items=[BestTimeResponse.from_record(record) for record in records]
        )

    @router.post(
        "/{case_id}/attempts",
        status_code=status.HTTP_201_CREATED,
        responses={200: {"description": "The attempt had already been saved."}},
    )
    async def save_attempt(
        case_id: CaseId,
        body: SaveAttemptRequest,
        response: Response,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Attempts,
    ) -> AttemptResponse:
        try:
            saved = await service.save_attempt(
                user_id,
                case_id,
                attempt_id=body.id,
                duration_ms=body.duration_ms,
                performed_at=body.performed_at,
            )
        except AttemptIdUnavailableError:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
        if not saved.created:
            response.status_code = status.HTTP_200_OK
        return AttemptResponse.from_attempt(saved.attempt)

    @router.get(
        "/{case_id}/attempts",
        description="The user's newest attempts at a case, newest first.",
    )
    async def list_attempts(
        case_id: CaseId,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Attempts,
        limit: Annotated[int, Query(ge=1, le=100)] = 12,
    ) -> CaseAttemptsResponse:
        attempts = await service.list_attempts(user_id, case_id, limit=limit)
        return CaseAttemptsResponse.from_attempts(attempts)

    return router
