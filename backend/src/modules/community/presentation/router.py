from collections.abc import Awaitable, Callable, Iterator
from contextlib import contextmanager
from typing import Annotated
from uuid import UUID

import structlog
from fastapi import APIRouter, Depends, HTTPException, Request, status

from src.core.rate_limiting import limiter
from src.modules.community.application.exceptions import (
    PersonNotFoundError,
    ReportNotFoundError,
)
from src.modules.community.application.leaderboard_service import LeaderboardService
from src.modules.community.application.moderation_service import ModerationService
from src.modules.community.application.people_service import PeopleService
from src.modules.community.domain import Board, InvalidReportError
from src.modules.community.presentation.schemas import (
    HiddenPeopleResponse,
    LeaderboardResponse,
    ModeratedPersonResponse,
    OwnPlaceResponse,
    PublicProfileResponse,
    RankedPersonResponse,
    ReportListResponse,
    ReportRequest,
    ReportResponse,
)
from src.shared.domain import UserId

security_logger = structlog.get_logger("security")

type UserIdDependency = Callable[..., Awaitable[UserId]]
type ViewerIdDependency = Callable[..., Awaitable[UserId | None]]


def build_router(
    current_user_id: UserIdDependency,
    viewer_id: ViewerIdDependency,
    admin_id: UserIdDependency,
    people_service: Callable[..., Awaitable[PeopleService]],
    leaderboard_service: Callable[..., Awaitable[LeaderboardService]],
    moderation_service: Callable[..., Awaitable[ModerationService]],
) -> APIRouter:
    router = APIRouter()
    type People = Annotated[PeopleService, Depends(people_service)]
    type Leaderboards = Annotated[LeaderboardService, Depends(leaderboard_service)]
    type Moderation = Annotated[ModerationService, Depends(moderation_service)]
    type User = Annotated[UserId, Depends(current_user_id)]
    type Viewer = Annotated[UserId | None, Depends(viewer_id)]
    type Admin = Annotated[UserId, Depends(admin_id)]

    # Before the next route. No username is that short.
    @router.get("/people/me", tags=["community"])
    async def get_own_public_profile(
        user_id: User, people: People
    ) -> PublicProfileResponse:
        """The profile as others would see it, also while they do not."""
        with _http_errors():
            return PublicProfileResponse.from_public(await people.get_own(user_id))

    @router.get("/people/{username}", tags=["community"])
    async def get_public_profile(
        username: str, viewer: Viewer, people: People
    ) -> PublicProfileResponse:
        """A profile that its owner shows to everyone, or to this user."""
        with _http_errors():
            return PublicProfileResponse.from_public(await people.get(username, viewer))

    @router.post(
        "/people/{username}/report",
        tags=["community"],
        status_code=status.HTTP_204_NO_CONTENT,
    )
    @limiter.limit("10/hour")
    async def report_profile(
        request: Request,
        username: str,
        body: ReportRequest,
        user_id: User,
        people: People,
    ) -> None:
        """Tell the administrators what is wrong with a profile.

        A second report about the same profile takes the place of the first.
        """
        with _http_errors():
            await people.report(user_id, username, body.text)

    @router.get("/leaderboards/{board}", tags=["community"])
    async def get_leaderboard(
        board: Board, leaderboards: Leaderboards
    ) -> LeaderboardResponse:
        """The first hundred places, the best first."""
        return LeaderboardResponse(
            items=[
                RankedPersonResponse.from_ranked(ranked)
                for ranked in await leaderboards.list_top(board)
            ]
        )

    @router.get("/leaderboards/{board}/me", tags=["community"])
    async def get_own_place(
        board: Board, user_id: User, leaderboards: Leaderboards
    ) -> OwnPlaceResponse:
        """The user's own place. It takes the latest solves into account."""
        return OwnPlaceResponse.from_own(
            await leaderboards.get_own_place(user_id, board)
        )

    @router.get("/admin/reports", tags=["admin"])
    async def list_reports(_: Admin, moderation: Moderation) -> ReportListResponse:
        return ReportListResponse(
            items=[
                ReportResponse.from_reported(item)
                for item in await moderation.list_reports()
            ]
        )

    @router.delete(
        "/admin/reports/{report_id}",
        tags=["admin"],
        status_code=status.HTTP_204_NO_CONTENT,
    )
    async def dismiss_report(
        report_id: UUID, user_id: Admin, moderation: Moderation
    ) -> None:
        """Leave the profile as it is."""
        with _http_errors():
            await moderation.dismiss_report(report_id)
        security_logger.info(
            "admin_report_dismissed",
            report_id=str(report_id),
            user_id=str(user_id.value),
        )

    @router.delete(
        "/admin/messages/{message_id}",
        tags=["admin"],
        status_code=status.HTTP_204_NO_CONTENT,
    )
    async def delete_message(
        message_id: UUID, user_id: Admin, moderation: Moderation
    ) -> None:
        """Delete a message of the chat, and settle the reports about it."""
        await moderation.delete_message(message_id)
        security_logger.info(
            "admin_message_deleted",
            message_id=str(message_id),
            user_id=str(user_id.value),
        )

    @router.get("/admin/people/hidden", tags=["admin"])
    async def list_hidden_profiles(
        _: Admin, moderation: Moderation
    ) -> HiddenPeopleResponse:
        return HiddenPeopleResponse(
            items=[
                ModeratedPersonResponse.from_profile(profile)
                for profile in await moderation.list_hidden()
            ]
        )

    @router.post(
        "/admin/people/{username}/hide",
        tags=["admin"],
        status_code=status.HTTP_204_NO_CONTENT,
    )
    async def hide_profile(
        username: str, user_id: Admin, moderation: Moderation
    ) -> None:
        """Hide a profile from everyone, and settle the reports about it."""
        with _http_errors():
            person_id = await moderation.hide(username)
        _log_change("hidden", person_id, user_id)

    @router.post(
        "/admin/people/{username}/unhide",
        tags=["admin"],
        status_code=status.HTTP_204_NO_CONTENT,
    )
    async def unhide_profile(
        username: str, user_id: Admin, moderation: Moderation
    ) -> None:
        """Leave it to the owner again whether others see the profile."""
        with _http_errors():
            person_id = await moderation.unhide(username)
        _log_change("shown", person_id, user_id)

    return router


def _log_change(action: str, person_id: UserId, user_id: UserId) -> None:
    security_logger.info(
        "admin_profile_changed",
        action=action,
        person_id=str(person_id.value),
        user_id=str(user_id.value),
    )


@contextmanager
def _http_errors() -> Iterator[None]:
    try:
        yield
    except PersonNotFoundError, ReportNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    except InvalidReportError:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT) from None
