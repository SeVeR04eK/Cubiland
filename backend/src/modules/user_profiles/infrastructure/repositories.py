from collections.abc import Collection

from pydantic import TypeAdapter
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.infrastructure.database.integrity import violated_constraint_name
from src.modules.user_profiles.domain.entities.user_profile import UserProfile
from src.modules.user_profiles.domain.entities.user_settings import (
    SettingsData,
    UserSettings,
)
from src.modules.user_profiles.domain.exceptions import UsernameAlreadyExistsError
from src.modules.user_profiles.domain.value_objects.user_profile_id import (
    UserProfileId,
)
from src.modules.user_profiles.domain.value_objects.username import Username
from src.modules.user_profiles.infrastructure.models import (
    UserProfileModel,
    UserSettingsModel,
)
from src.shared.domain import UserId

_USERNAME_CONSTRAINT = "uq_user_profile_profiles_username"

# Converts between the domain's dataclass and the JSONB column. A setting that
# is missing from an older record gets its default.
_SETTINGS_DATA = TypeAdapter(SettingsData)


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

    async def get_by_user_id_for_update(self, user_id: UserId) -> UserProfile | None:
        # populate_existing: the session may already hold this row from an
        # earlier unlocked read, and without it the identity map would return
        # that stale copy instead of the state read under the lock.
        model = await self._session.scalar(
            select(UserProfileModel)
            .where(UserProfileModel.user_id == user_id.value)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        return _profile_from_model(model) if model is not None else None

    async def get_by_username(self, username: Username) -> UserProfile | None:
        model = await self._session.scalar(
            select(UserProfileModel).where(UserProfileModel.username == username.value)
        )
        return _profile_from_model(model) if model is not None else None

    async def list_by_user_ids(self, user_ids: Collection[UserId]) -> list[UserProfile]:
        models = await self._session.scalars(
            select(UserProfileModel).where(
                UserProfileModel.user_id.in_([user_id.value for user_id in user_ids])
            )
        )
        return [_profile_from_model(model) for model in models]

    async def list_hidden(self) -> list[UserProfile]:
        models = await self._session.scalars(
            select(UserProfileModel)
            .where(UserProfileModel.hidden_at.is_not(None))
            .order_by(UserProfileModel.hidden_at.desc(), UserProfileModel.id)
        )
        return [_profile_from_model(model) for model in models]

    async def add(self, profile: UserProfile) -> None:
        self._session.add(
            UserProfileModel(
                id=profile.id.value,
                user_id=profile.user_id.value,
                username=profile.username.value,
                display_name=profile.display_name,
                avatar_media_id=profile.avatar_media_id,
                bio=profile.bio,
                is_public=profile.is_public,
                hidden_at=profile.hidden_at,
                created_at=profile.created_at,
                updated_at=profile.updated_at,
            )
        )
        await self._flush_reporting_username_conflict()

    async def update(self, profile: UserProfile) -> None:
        model = await self._session.get(UserProfileModel, profile.id.value)
        if model is None:
            return
        model.username = profile.username.value
        model.display_name = profile.display_name
        model.avatar_media_id = profile.avatar_media_id
        model.bio = profile.bio
        model.is_public = profile.is_public
        model.hidden_at = profile.hidden_at
        model.updated_at = profile.updated_at
        await self._flush_reporting_username_conflict()

    async def _flush_reporting_username_conflict(self) -> None:
        # Flush now so a username taken by a concurrent writer is reported here
        # as a domain error, instead of as an IntegrityError at commit that the
        # caller's unit of work (possibly another module's) would have to know
        # this table's constraint names to interpret. The constraint is not
        # deferrable, so the violation is raised by this INSERT/UPDATE. The
        # failed flush leaves the transaction unusable; raising out of it rolls
        # it back.
        try:
            await self._session.flush()
        except IntegrityError as error:
            if violated_constraint_name(error) == _USERNAME_CONSTRAINT:
                raise UsernameAlreadyExistsError() from error
            raise


class SqlAlchemyUserSettingsRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get(self, user_id: UserId) -> UserSettings | None:
        model = await self._session.get(UserSettingsModel, user_id.value)
        return _settings_from_model(model) if model is not None else None

    async def get_or_add_for_update(self, settings: UserSettings) -> UserSettings:
        # Inserted before it is read, because a row that does not exist yet
        # cannot be locked. Of two first updates sent at once, one INSERT waits
        # for the other and then does nothing, and the SELECT returns the row
        # that the other one committed.
        await self._session.execute(
            insert(UserSettingsModel)
            .values(
                user_id=settings.user_id.value,
                settings_data=_SETTINGS_DATA.dump_python(settings.data, mode="json"),
                created_at=settings.created_at,
                updated_at=settings.updated_at,
            )
            .on_conflict_do_nothing(index_elements=[UserSettingsModel.user_id])
        )
        # populate_existing: without it a copy of the row read earlier in this
        # session would be returned instead of the state read under the lock.
        models = await self._session.scalars(
            select(UserSettingsModel)
            .where(UserSettingsModel.user_id == settings.user_id.value)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        return _settings_from_model(models.one())

    async def update(self, settings: UserSettings) -> None:
        model = await self._session.get(UserSettingsModel, settings.user_id.value)
        if model is None:
            return
        model.settings_data = _SETTINGS_DATA.dump_python(settings.data, mode="json")
        model.updated_at = settings.updated_at
        await self._session.flush()


def _settings_from_model(model: UserSettingsModel) -> UserSettings:
    return UserSettings(
        user_id=UserId(model.user_id),
        data=_SETTINGS_DATA.validate_python(model.settings_data),
        created_at=model.created_at,
        updated_at=model.updated_at,
    )


def _profile_from_model(model: UserProfileModel) -> UserProfile:
    return UserProfile(
        UserProfileId(model.id),
        UserId(model.user_id),
        Username(model.username),
        model.display_name,
        avatar_media_id=model.avatar_media_id,
        bio=model.bio,
        is_public=model.is_public,
        hidden_at=model.hidden_at,
        created_at=model.created_at,
        updated_at=model.updated_at,
    )
