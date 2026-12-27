from datetime import datetime
from typing import Annotated, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from src.modules.community.application.leaderboard_service import (
    OwnPlace,
    RankedPerson,
)
from src.modules.community.application.moderation_service import ReportedPerson
from src.modules.community.application.people_service import PublicProfile
from src.modules.community.domain import MAX_REPORT_LENGTH
from src.modules.progression.domain import Achievement
from src.modules.statistics.domain import Metric
from src.modules.user_profiles.domain import UserProfile


class PersonResponse(BaseModel):
    username: str
    display_name: str
    avatar_media_id: UUID | None = Field(
        description="The picture, at `/media/{avatar_media_id}`."
    )

    @classmethod
    def from_profile(cls, profile: UserProfile) -> Self:
        return cls(
            username=profile.username.value,
            display_name=profile.display_name,
            avatar_media_id=profile.avatar_media_id,
        )


class BestTimeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    metric: Metric
    time_ms: int


class AwardResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    achievement: Achievement
    earned_at: datetime


class PublicProfileResponse(PersonResponse):
    bio: str | None
    created_at: datetime = Field(description="When the user signed up.")
    solve_count: int
    best_times: list[BestTimeResponse] = Field(
        description="Only those that there are enough solves for."
    )
    stars: int
    level: int
    achievements: list[AwardResponse] = Field(description="The earliest first.")

    @classmethod
    def from_public(cls, public: PublicProfile) -> Self:
        person = PersonResponse.from_profile(public.profile)
        return cls(
            **person.model_dump(),
            bio=public.profile.bio,
            created_at=public.profile.created_at,
            solve_count=public.solve_count,
            best_times=[BestTimeResponse.model_validate(b) for b in public.best_times],
            stars=public.stars,
            level=public.level,
            achievements=[AwardResponse.model_validate(a) for a in public.awards],
        )


class ReportRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=1, max_length=MAX_REPORT_LENGTH
        ),
    ] = Field(description="What is wrong with it.")


class ModeratedPersonResponse(PersonResponse):
    """A profile with everything in it that can be wrong."""

    bio: str | None
    hidden_at: datetime | None

    @classmethod
    def from_profile(cls, profile: UserProfile) -> Self:
        return cls(
            username=profile.username.value,
            display_name=profile.display_name,
            avatar_media_id=profile.avatar_media_id,
            bio=profile.bio,
            hidden_at=profile.hidden_at,
        )


class ReportedMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    text: str


class ReportResponse(BaseModel):
    id: UUID
    person: ModeratedPersonResponse
    text: str
    message: ReportedMessageResponse | None = Field(
        description="A copy of the message that it is about, or null for the profile."
    )
    reported_by: str = Field(description="The username of who reported it.")
    created_at: datetime

    @classmethod
    def from_reported(cls, item: ReportedPerson) -> Self:
        return cls(
            id=item.report.id,
            person=ModeratedPersonResponse.from_profile(item.person),
            text=item.report.text,
            message=(
                ReportedMessageResponse.model_validate(item.report.message)
                if item.report.message
                else None
            ),
            reported_by=item.reporter.username.value,
            created_at=item.report.created_at,
        )


class ReportListResponse(BaseModel):
    items: list[ReportResponse]


class HiddenPeopleResponse(BaseModel):
    items: list[ModeratedPersonResponse]


class RankedPersonResponse(BaseModel):
    place: int = Field(description="Users with the same value share a place.")
    value: int
    person: PersonResponse

    @classmethod
    def from_ranked(cls, ranked: RankedPerson) -> Self:
        return cls(
            place=ranked.place.number,
            value=ranked.place.standing.value,
            person=PersonResponse.from_profile(ranked.person),
        )


class LeaderboardResponse(BaseModel):
    items: list[RankedPersonResponse]


class OwnPlaceResponse(BaseModel):
    is_visible: bool = Field(
        description="Only users with a visible profile have a place."
    )
    place: int | None
    value: int | None

    @classmethod
    def from_own(cls, own: OwnPlace) -> Self:
        place = own.place
        return cls(
            is_visible=own.is_visible,
            place=place.number if place else None,
            value=place.standing.value if place else None,
        )
