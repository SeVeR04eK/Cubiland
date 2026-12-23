from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.infrastructure.database.session import get_session
from src.modules.user_profiles.application.profile_service import UserProfileService
from src.modules.user_profiles.application.settings_service import (
    UserSettingsService,
)
from src.modules.user_profiles.infrastructure.unit_of_work import (
    SqlAlchemyUserProfilesUnitOfWork,
)


async def get_user_profile_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> UserProfileService:
    """Wire the profile service per request.

    FastAPI caches ``get_session`` per request, so this is the same session the
    authentication dependency has already read through; the unit of work is
    written to join the transaction those reads began.
    """
    return UserProfileService(SqlAlchemyUserProfilesUnitOfWork(session))


async def get_user_settings_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> UserSettingsService:
    """Wire the settings service per request, like the profile service."""
    return UserSettingsService(SqlAlchemyUserProfilesUnitOfWork(session))
