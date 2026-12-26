"""Cross-module wiring for the Community module.

A public profile shows what other modules have stored. Community knows only
their domains, so the repositories that read from them are supplied here.
"""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.composition.user_profiles import admin_id, current_user_id
from src.infrastructure.database.session import get_session
from src.modules.community.application.moderation_service import ModerationService
from src.modules.community.application.people_service import PeopleService
from src.modules.community.infrastructure.unit_of_work import (
    SqlAlchemyCommunityUnitOfWork,
)
from src.modules.community.presentation.router import build_router
from src.modules.progression.infrastructure.repositories import (
    SqlAlchemyAchievementAwardRepository,
)
from src.modules.solving.infrastructure.repositories import (
    SqlAlchemySolveResultRepository,
)
from src.modules.user_profiles.infrastructure.repositories import (
    SqlAlchemyUserProfileRepository,
)
from src.shared.clock import SystemClock


def _unit_of_work(session: AsyncSession) -> SqlAlchemyCommunityUnitOfWork:
    return SqlAlchemyCommunityUnitOfWork(
        session, SqlAlchemyUserProfileRepository(session)
    )


async def get_people_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> PeopleService:
    # All of them read in the same transaction.
    return PeopleService(
        _unit_of_work(session),
        SqlAlchemySolveResultRepository(session),
        SqlAlchemyAchievementAwardRepository(session),
        SystemClock(),
    )


async def get_moderation_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> ModerationService:
    return ModerationService(_unit_of_work(session), SystemClock())


def build_community_router() -> APIRouter:
    return build_router(
        current_user_id, admin_id, get_people_service, get_moderation_service
    )
