from collections.abc import Awaitable, Callable
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from fastapi.exceptions import RequestValidationError

from src.core.schema_types import UtcDatetime
from src.modules.solving.application.exceptions import (
    SessionFolderNotFoundError,
    SolveIdUnavailableError,
    SolveNotFoundError,
    SolveSessionNotFoundError,
)
from src.modules.solving.application.import_service import (
    ImportedSolve,
    SolveImportService,
)
from src.modules.solving.application.session_service import SolveSessionService
from src.modules.solving.application.solve_service import (
    NewSolve,
    SolveService,
)
from src.modules.solving.domain import (
    Puzzle,
    SolveFilter,
    SolveSort,
    SolvingDomainError,
    SortOrder,
)
from src.modules.solving.presentation.dependencies import (
    get_solve_import_service,
    get_solve_service,
    get_solve_session_service,
)
from src.modules.solving.presentation.schemas import (
    CreateSolveRequest,
    CreateSolveSessionRequest,
    ImportSolvesRequest,
    ImportSolvesResponse,
    MoveFolderRequest,
    SolveListResponse,
    SolvePaginationResponse,
    SolveResponse,
    SolveSessionListResponse,
    SolveSessionResponse,
    UpdateSolveRequest,
    UpdateSolveSessionRequest,
)
from src.shared.domain import UserId

type CurrentUserIdDependency = Callable[..., Awaitable[UserId]]
type Solves = Annotated[SolveService, Depends(get_solve_service)]
type Imports = Annotated[SolveImportService, Depends(get_solve_import_service)]
type Sessions = Annotated[SolveSessionService, Depends(get_solve_session_service)]
type Limit = Annotated[int, Query(ge=1, le=100)]
# More than elsewhere, because an export reads all of them, often thousands.
type SolveLimit = Annotated[int, Query(ge=1, le=1_000)]
# The upper bound is PostgreSQL's bigint, which OFFSET is sent as.
type Offset = Annotated[int, Query(ge=0, le=2**63 - 1)]


def build_router(current_user_id: CurrentUserIdDependency) -> APIRouter:
    """Build the solve routes around the caller's authentication.

    As in User Profiles, the composition root passes in ``current_user_id``, a
    dependency that authenticates the request and returns the caller's id. Every
    use case is limited to that user, so another user's data is a 404.
    """
    router = APIRouter(tags=["solves"])

    @router.post(
        "/solves",
        status_code=status.HTTP_201_CREATED,
        responses={200: {"description": "The solve had already been saved."}},
    )
    async def save_solve(
        body: CreateSolveRequest,
        response: Response,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Solves,
    ) -> SolveResponse:
        try:
            saved = await service.save_solve(user_id, NewSolve(**body.model_dump()))
        except SolveSessionNotFoundError as error:
            # 422 on the field rather than 404: the path is right, and the
            # client can save the solve in another session.
            raise _field_error("body", "session_id", error) from None
        except SolveIdUnavailableError:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
        except SolvingDomainError:
            raise _invalid_data() from None
        if not saved.created:
            response.status_code = status.HTTP_200_OK
        return SolveResponse.from_solve(saved.solve)

    @router.post(
        "/solves/import",
        description=(
            "Adds solves from another timer to a session. Those that the user "
            "already has are left out, so the same solves can be sent again."
        ),
    )
    async def import_solves(
        body: ImportSolvesRequest,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Imports,
    ) -> ImportSolvesResponse:
        solves = [ImportedSolve(**solve.model_dump()) for solve in body.solves]
        try:
            added = await service.import_solves(user_id, body.session_id, solves)
        except SolveSessionNotFoundError as error:
            raise _field_error("body", "session_id", error) from None
        except SolvingDomainError:
            raise _invalid_data() from None
        return ImportSolvesResponse(added=added)

    @router.get("/solves")
    async def list_solves(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Solves,
        session_id: UUID | None = None,
        puzzle: Annotated[
            Puzzle | None, Query(description="Only of the sessions with this cube.")
        ] = None,
        solved_from: Annotated[UtcDatetime | None, Query(alias="from")] = None,
        solved_to: Annotated[UtcDatetime | None, Query(alias="to")] = None,
        sort_by: SolveSort = SolveSort.SOLVED_AT,
        sort_order: SortOrder = SortOrder.DESC,
        limit: SolveLimit = 20,
        offset: Offset = 0,
    ) -> SolveListResponse:
        if solved_from and solved_to and solved_from > solved_to:
            raise _field_error("query", "to", "Must not be earlier than from.")
        page = await service.list_solves(
            user_id,
            SolveFilter(
                session_id=session_id,
                puzzle=puzzle,
                solved_from=solved_from,
                solved_to=solved_to,
            ),
            sort_by=sort_by,
            sort_order=sort_order,
            limit=limit,
            offset=offset,
        )
        return SolveListResponse(
            items=[SolveResponse.from_solve(solve) for solve in page.items],
            pagination=SolvePaginationResponse(
                limit=limit, offset=offset, total=page.total
            ),
        )

    @router.get("/solves/{solve_id}")
    async def get_solve(
        solve_id: UUID,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Solves,
    ) -> SolveResponse:
        try:
            solve = await service.get_solve(user_id, solve_id)
        except SolveNotFoundError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        return SolveResponse.from_solve(solve)

    @router.patch("/solves/{solve_id}")
    async def update_solve(
        solve_id: UUID,
        body: UpdateSolveRequest,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Solves,
    ) -> SolveResponse:
        try:
            solve = await service.update_solve(user_id, solve_id, body.to_changes())
        except SolveNotFoundError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        except SolvingDomainError:
            raise _invalid_data() from None
        return SolveResponse.from_solve(solve)

    @router.delete("/solves/{solve_id}", status_code=status.HTTP_204_NO_CONTENT)
    async def delete_solve(
        solve_id: UUID,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Solves,
    ) -> None:
        try:
            await service.delete_solve(user_id, solve_id)
        except SolveNotFoundError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None

    @router.get("/solve-sessions")
    async def list_solve_sessions(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Sessions,
        limit: Limit = 20,
        offset: Offset = 0,
    ) -> SolveSessionListResponse:
        page = await service.list_sessions(user_id, limit=limit, offset=offset)
        return SolveSessionListResponse(
            items=[SolveSessionResponse.from_overview(item) for item in page.items],
            pagination=SolvePaginationResponse(
                limit=limit, offset=offset, total=page.total
            ),
        )

    @router.post("/solve-sessions", status_code=status.HTTP_201_CREATED)
    async def create_solve_session(
        body: CreateSolveSessionRequest,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Sessions,
    ) -> SolveSessionResponse:
        try:
            session = await service.create_session(user_id, body.name, body.puzzle)
        except SolvingDomainError:
            raise _invalid_data() from None
        return SolveSessionResponse.from_overview(session)

    @router.patch(
        "/solve-session-folders",
        status_code=status.HTTP_204_NO_CONTENT,
        description="Renames a folder, or takes all sessions out of it.",
    )
    async def move_session_folder(
        body: MoveFolderRequest,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Sessions,
    ) -> None:
        try:
            await service.move_folder(user_id, body.folder, body.to_folder)
        except SessionFolderNotFoundError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        except SolvingDomainError:
            raise _invalid_data() from None

    @router.patch("/solve-sessions/{session_id}")
    async def update_solve_session(
        session_id: UUID,
        body: UpdateSolveSessionRequest,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Sessions,
    ) -> SolveSessionResponse:
        try:
            session = await service.change_session(
                user_id, session_id, body.to_changes()
            )
        except SolveSessionNotFoundError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        except SolvingDomainError:
            raise _invalid_data() from None
        return SolveSessionResponse.from_overview(session)

    @router.delete(
        "/solve-sessions/{session_id}",
        status_code=status.HTTP_204_NO_CONTENT,
        description="Deletes the session and all its solves.",
    )
    async def delete_solve_session(
        session_id: UUID,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Sessions,
    ) -> None:
        try:
            await service.delete_session(user_id, session_id)
        except SolveSessionNotFoundError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None

    return router


def _invalid_data() -> HTTPException:
    # Only for what the request schemas let through, such as NUL characters.
    return HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)


def _field_error(location: str, field: str, message: object) -> RequestValidationError:
    # Rendered by the central handler in the shape of the schemas' own errors.
    return RequestValidationError(
        [{"type": "value_error", "loc": (location, field), "msg": str(message)}]
    )
