from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status

from src.modules.algorithms.application.attempt_service import AttemptService
from src.modules.algorithms.application.choice_service import ChoiceService
from src.modules.algorithms.application.exceptions import AttemptIdUnavailableError
from src.modules.algorithms.application.mark_service import MarkService
from src.modules.algorithms.domain import CASE_IDS
from src.modules.algorithms.presentation.dependencies import (
    get_attempt_service,
    get_choice_service,
    get_mark_service,
)
from src.modules.algorithms.presentation.schemas import (
    AttemptResponse,
    BestTimeResponse,
    BestTimesResponse,
    CaseAttemptsResponse,
    CaseMarkResponse,
    CaseMarksResponse,
    ChooseAlgorithmRequest,
    ChosenAlgorithmResponse,
    ChosenAlgorithmsResponse,
    SaveAttemptRequest,
    SetMarkRequest,
    SlowCaseResponse,
    SlowestCasesResponse,
)
from src.shared.domain import UserId


def _known_case(
    case_id: Annotated[
        str, Path(description="A case, such as pll-t, oll-27 or f2l-4.")
    ],
) -> str:
    if case_id not in CASE_IDS:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    return case_id


type CurrentUserIdDependency = Callable[..., Awaitable[UserId]]
type Attempts = Annotated[AttemptService, Depends(get_attempt_service)]
type Marks = Annotated[MarkService, Depends(get_mark_service)]
type Choices = Annotated[ChoiceService, Depends(get_choice_service)]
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

    @router.get(
        "/slowest",
        description=(
            "Up to five cases that take the user longest, slowest first. The mean "
            "time of the newest five attempts at a case counts."
        ),
    )
    async def list_slowest_cases(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Attempts,
    ) -> SlowestCasesResponse:
        averages = await service.list_slowest(user_id)
        return SlowestCasesResponse(
            items=[SlowCaseResponse.from_average(average) for average in averages]
        )

    @router.get(
        "/marks",
        description=(
            "The cases that the user marked as learning or learned. A case "
            "without a mark is missing."
        ),
    )
    async def list_marks(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Marks,
    ) -> CaseMarksResponse:
        marks = await service.list_marks(user_id)
        return CaseMarksResponse(
            items=[CaseMarkResponse.from_mark(mark) for mark in marks]
        )

    @router.put("/{case_id}/mark", status_code=status.HTTP_204_NO_CONTENT)
    async def set_mark(
        case_id: CaseId,
        body: SetMarkRequest,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Marks,
    ) -> None:
        await service.set_mark(user_id, case_id, body.mark)

    @router.delete(
        "/{case_id}/mark",
        status_code=status.HTTP_204_NO_CONTENT,
        description="Takes the mark away. Repeating it changes nothing.",
    )
    async def remove_mark(
        case_id: CaseId,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Marks,
    ) -> None:
        await service.remove_mark(user_id, case_id)

    @router.get(
        "/choices",
        description=(
            "The algorithms that the user chose in place of the usual ones. A "
            "case that is solved with its usual algorithm is missing."
        ),
    )
    async def list_choices(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Choices,
    ) -> ChosenAlgorithmsResponse:
        choices = await service.list_choices(user_id)
        return ChosenAlgorithmsResponse(
            items=[ChosenAlgorithmResponse.from_choice(chosen) for chosen in choices]
        )

    @router.put("/{case_id}/choice", status_code=status.HTTP_204_NO_CONTENT)
    async def choose_algorithm(
        case_id: CaseId,
        body: ChooseAlgorithmRequest,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Choices,
    ) -> None:
        await service.choose(user_id, case_id, body.moves)

    @router.delete(
        "/{case_id}/choice",
        status_code=status.HTTP_204_NO_CONTENT,
        description="Goes back to the usual algorithm. Repeating it changes nothing.",
    )
    async def remove_choice(
        case_id: CaseId,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Choices,
    ) -> None:
        await service.remove_choice(user_id, case_id)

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
