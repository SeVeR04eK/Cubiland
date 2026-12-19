from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.infrastructure.database.integrity import violated_constraint_name
from src.modules.identity.domain.value_objects.user_id import UserId
from src.modules.user_profiles.domain.entities.user_profile import UserProfile
from src.modules.user_profiles.domain.exceptions import UsernameAlreadyExistsError
from src.modules.user_profiles.domain.value_objects.user_profile_id import (
    UserProfileId,
)
from src.modules.user_profiles.domain.value_objects.username import Username
from src.modules.user_profiles.infrastructure.models import UserProfileModel


class SqlAlchemyUserProfileRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_id(
        self,
        profile_id: UserProfileId,
    ) -> UserProfile | None:
        model = await self._session.get(UserProfileModel, profile_id.value)
        return _profile_from_model(model) if model is not None else None

    async def get_by_user_id(self, user_id: UserId) -> UserProfile | None:
        model = await self._session.scalar(
            select(UserProfileModel).where(UserProfileModel.user_id == user_id.value)
        )
        return _profile_from_model(model) if model is not None else None

    async def get_by_username(self, username: Username) -> UserProfile | None:
        model = await self._session.scalar(
            select(UserProfileModel).where(UserProfileModel.username == username.value)
        )
        return _profile_from_model(model) if model is not None else None

    async def add(self, profile: UserProfile) -> None:
        self._session.add(
            UserProfileModel(
                id=profile.id.value,
                user_id=profile.user_id.value,
                username=profile.username.value,
                display_name=profile.display_name,
                avatar_media_id=profile.avatar_media_id,
                bio=profile.bio,
                created_at=profile.created_at,
                updated_at=profile.updated_at,
            )
        )
        # Flush now so a username taken by a concurrent writer is reported here
        # as a domain error, instead of as an IntegrityError at commit that the
        # caller's unit of work (possibly another module's) would have to know
        # this table's constraint names to interpret. The constraint is not
        # deferrable, so the violation is raised by this INSERT. The failed
        # flush leaves the transaction unusable; raising out of it rolls it back.
        try:
            await self._session.flush()
        except IntegrityError as error:
            if violated_constraint_name(error) == "uq_user_profile_profiles_username":
                raise UsernameAlreadyExistsError() from error
            raise

    async def update(self, profile: UserProfile) -> None:
        model = await self._session.get(UserProfileModel, profile.id.value)
        if model is None:
            return
        model.username = profile.username.value
        model.display_name = profile.display_name
        model.avatar_media_id = profile.avatar_media_id
        model.bio = profile.bio
        model.updated_at = profile.updated_at


def _profile_from_model(model: UserProfileModel) -> UserProfile:
    return UserProfile(
        UserProfileId(model.id),
        UserId(model.user_id),
        Username(model.username),
        model.display_name,
        avatar_media_id=model.avatar_media_id,
        bio=model.bio,
        created_at=model.created_at,
        updated_at=model.updated_at,
    )
