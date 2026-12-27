from collections.abc import Awaitable, Callable, Iterator
from contextlib import contextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status

from src.core.rate_limiting import limiter
from src.modules.community.application.exceptions import (
    PersonNotFoundError,
    TooManyFriendsError,
)
from src.modules.community.application.friend_service import FriendService
from src.modules.community.presentation.friend_schemas import (
    FriendLinkRequest,
    FriendLinkResponse,
    FriendRequestsResponse,
    FriendshipResponse,
    FriendsResponse,
)
from src.modules.community.presentation.schemas import PersonResponse
from src.shared.domain import UserId


def build_friend_router(
    current_user_id: Callable[..., Awaitable[UserId]],
    friend_service: Callable[..., Awaitable[FriendService]],
) -> APIRouter:
    router = APIRouter(tags=["community"])
    type Friends = Annotated[FriendService, Depends(friend_service)]
    type User = Annotated[UserId, Depends(current_user_id)]

    @router.get("/friends")
    async def list_friends(user_id: User, friends: Friends) -> FriendsResponse:
        """The friends with their best results, and the open requests."""
        with _http_errors():
            return FriendsResponse.from_overview(await friends.get_overview(user_id))

    @router.get("/friend-requests")
    async def count_friend_requests(
        user_id: User, friends: Friends
    ) -> FriendRequestsResponse:
        """How many users wait for an answer."""
        return FriendRequestsResponse(count=await friends.count_requests(user_id))

    @router.get("/friends/{username}")
    async def get_friendship(
        username: str, user_id: User, friends: Friends
    ) -> FriendshipResponse:
        """How the user stands to someone whose profile they see."""
        with _http_errors():
            return FriendshipResponse(
                friendship=await friends.get_friendship(user_id, username)
            )

    @router.put("/friends/{username}")
    @limiter.limit("30/hour")
    async def add_friend(
        request: Request, username: str, user_id: User, friends: Friends
    ) -> FriendshipResponse:
        """Ask someone to be a friend, or agree to their request."""
        with _http_errors():
            return FriendshipResponse(friendship=await friends.add(user_id, username))

    @router.delete("/friends/{username}", status_code=status.HTTP_204_NO_CONTENT)
    async def remove_friend(username: str, user_id: User, friends: Friends) -> None:
        """End a friendship, refuse a request or take back one's own."""
        await friends.remove(user_id, username)

    # Apart from the names, because "link" could be one.
    @router.post("/friend-links")
    @limiter.limit("30/hour")
    async def renew_friend_link(
        request: Request, user_id: User, friends: Friends
    ) -> FriendLinkResponse:
        """Make a new link. The one from before no longer works."""
        return FriendLinkResponse(link_code=await friends.renew_link(user_id))

    # The code stands in the body, because the address of a request is logged.
    @router.post("/friend-links/open")
    async def open_friend_link(
        body: FriendLinkRequest, friends: Friends
    ) -> PersonResponse:
        """Who invites the one that opens the link."""
        with _http_errors():
            return PersonResponse.from_profile(await friends.get_by_link(body.code))

    @router.post("/friend-links/accept")
    @limiter.limit("30/hour")
    async def accept_friend_link(
        request: Request, body: FriendLinkRequest, user_id: User, friends: Friends
    ) -> PersonResponse:
        """Become a friend of the one who sent the link."""
        with _http_errors():
            return PersonResponse.from_profile(
                await friends.accept_link(user_id, body.code)
            )

    return router


@contextmanager
def _http_errors() -> Iterator[None]:
    try:
        yield
    except PersonNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    except TooManyFriendsError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="One of both cannot have another friend.",
        ) from None
