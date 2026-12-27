from typing import Self

from pydantic import BaseModel, ConfigDict, Field

from src.modules.community.application.friend_service import Friend, FriendOverview
from src.modules.community.domain import Board, Friendship
from src.modules.community.presentation.schemas import PersonResponse


class FriendResponse(BaseModel):
    person: PersonResponse
    bests: dict[Board, int] = Field(
        description="The best results, without the boards that there is nothing for."
    )

    @classmethod
    def from_friend(cls, friend: Friend) -> Self:
        return cls(
            person=PersonResponse.from_profile(friend.person), bests=friend.bests
        )


class FriendsResponse(BaseModel):
    user: FriendResponse = Field(description="The user, to be compared with them.")
    friends: list[FriendResponse]
    requests: list[PersonResponse] = Field(description="Who asks the user.")
    asked: list[PersonResponse] = Field(description="Whom the user has asked.")
    link_code: str = Field(description="Whoever has it can become a friend.")

    @classmethod
    def from_overview(cls, overview: FriendOverview) -> Self:
        return cls(
            user=FriendResponse.from_friend(overview.user),
            friends=[FriendResponse.from_friend(item) for item in overview.friends],
            requests=[PersonResponse.from_profile(item) for item in overview.requests],
            asked=[PersonResponse.from_profile(item) for item in overview.asked],
            link_code=overview.link_code,
        )


class FriendshipResponse(BaseModel):
    friendship: Friendship


class FriendRequestsResponse(BaseModel):
    count: int


class FriendLinkResponse(BaseModel):
    link_code: str


class FriendLinkRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(max_length=64)
