"""Cross-module wiring for the Community module.

A public profile shows what other modules have stored. Community knows only
their domains, so the repositories that read from them are supplied here.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from secrets import SystemRandom, token_urlsafe
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.composition.features import chat_is_on
from src.composition.user_profiles import admin_id, current_user_id, viewer_id
from src.infrastructure.database.session import get_session
from src.modules.community.application.chat_service import ChatService
from src.modules.community.application.competition_service import CompetitionService
from src.modules.community.application.friend_service import FriendService
from src.modules.community.application.leaderboard_service import LeaderboardService
from src.modules.community.application.moderation_service import ModerationService
from src.modules.community.application.people_service import PeopleService
from src.modules.community.application.standing_calculator import StandingCalculator
from src.modules.community.infrastructure.unit_of_work import (
    SqlAlchemyCommunityUnitOfWork,
)
from src.modules.community.presentation.chat_router import build_chat_router
from src.modules.community.presentation.competition_router import (
    build_competition_router,
)
from src.modules.community.presentation.friend_router import build_friend_router
from src.modules.community.presentation.router import build_router
from src.modules.progression.infrastructure.repositories import (
    SqlAlchemyAchievementAwardRepository,
)
from src.modules.solving.infrastructure.repositories import (
    SqlAlchemySolveResultRepository,
)
from src.modules.user_profiles.infrastructure.models import UserProfileModel
from src.modules.user_profiles.infrastructure.repositories import (
    SqlAlchemyUserProfileRepository,
)
from src.shared.clock import SystemClock

# The same as ``UserProfile.is_visible``, for queries over many users.
VISIBLE_USERS = select(UserProfileModel.user_id).where(
    UserProfileModel.is_public, UserProfileModel.hidden_at.is_(None)
)


def _unit_of_work(session: AsyncSession) -> SqlAlchemyCommunityUnitOfWork:
    return SqlAlchemyCommunityUnitOfWork(
        session, SqlAlchemyUserProfileRepository(session), VISIBLE_USERS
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


def _standing_calculator(session: AsyncSession) -> StandingCalculator:
    return StandingCalculator(
        SqlAlchemySolveResultRepository(session),
        SqlAlchemyAchievementAwardRepository(session),
    )


def build_leaderboard_service(session: AsyncSession) -> LeaderboardService:
    return LeaderboardService(_unit_of_work(session), _standing_calculator(session))


async def get_leaderboard_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> LeaderboardService:
    return build_leaderboard_service(session)


@asynccontextmanager
async def open_leaderboards() -> AsyncIterator[LeaderboardService]:
    """The service with a connection of its own, for a task."""
    async with _task_session() as session:
        yield build_leaderboard_service(session)


@asynccontextmanager
async def _task_session() -> AsyncIterator[AsyncSession]:
    # Imported lazily, as in the Celery tasks.
    from src.infrastructure.database.engine import SessionFactory, engine

    try:
        async with SessionFactory() as session:
            yield session
    finally:
        # The connections belong to the event loop of this run.
        await engine.dispose()


async def get_moderation_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> ModerationService:
    return ModerationService(_unit_of_work(session), SystemClock())


def build_chat_service(session: AsyncSession) -> ChatService:
    return ChatService(_unit_of_work(session), SystemClock())


async def getbuild_chat_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> ChatService:
    return build_chat_service(session)


@asynccontextmanager
async def open_chat() -> AsyncIterator[ChatService]:
    """The service with a connection of its own, for a task."""
    async with _task_session() as session:
        yield build_chat_service(session)


async def get_competition_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> CompetitionService:
    return CompetitionService(_unit_of_work(session), SystemClock(), SystemRandom())


async def get_friend_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> FriendService:
    return FriendService(
        _unit_of_work(session),
        _standing_calculator(session),
        SystemClock(),
        lambda: token_urlsafe(16),
    )


def build_community_router() -> APIRouter:
    router = build_router(
        current_user_id,
        viewer_id,
        admin_id,
        get_people_service,
        get_leaderboard_service,
        get_moderation_service,
    )
    router.include_router(
        build_competition_router(current_user_id, get_competition_service)
    )
    router.include_router(build_friend_router(current_user_id, get_friend_service))
    router.include_router(
        build_chat_router(chat_is_on, current_user_id, getbuild_chat_service)
    )
    return router
