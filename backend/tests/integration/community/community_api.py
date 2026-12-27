from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import httpx2
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.rate_limiting import limiter
from src.infrastructure.database.session import get_session
from src.main import api_app
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.models import UserModel
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
    get_optional_user,
)
from src.modules.solving.infrastructure.models import SolveModel, SolveSessionModel
from src.modules.user_profiles.infrastructure.models import UserProfileModel
from src.shared.domain import UserId

type Sessions = async_sessionmaker[AsyncSession]

NOW = datetime(2026, 12, 26, 12, tzinfo=UTC)


class CommunityApi(httpx2.AsyncClient):
    """Client whose requests are authenticated as the user of ``act_as``."""

    sessions: Sessions
    user: AuthenticatedUser | None = None

    def act_as(self, user_id: UserId, *, is_admin: bool = False) -> None:
        roles = (Role.USER, Role.ADMIN) if is_admin else (Role.USER,)
        self.user = AuthenticatedUser(id=user_id, roles=roles, session_id=uuid4())

    async def store(self, *models: Any) -> None:
        async with self.sessions.begin() as session:
            session.add_all(models)

    async def add_person(
        self, username: str, *, is_public: bool = True, **fields: Any
    ) -> UserId:
        user_id = UserId.new()
        await self.store(
            UserModel(
                id=user_id.value,
                email=f"{user_id.value}@example.com",
                password_hash="hash",
                created_at=NOW,
                updated_at=NOW,
            )
        )
        await self.store(
            UserProfileModel(
                id=uuid4(),
                user_id=user_id.value,
                username=username,
                display_name=username.title(),
                is_public=is_public,
                created_at=NOW,
                updated_at=NOW,
                **fields,
            )
        )
        return user_id

    async def solve(
        self, user_id: UserId, *durations_ms: int, puzzle: str = "CUBE_3"
    ) -> None:
        """Save solves a minute apart, in a session of their own."""
        session_id = uuid4()
        await self.store(
            SolveSessionModel(
                id=session_id,
                user_id=user_id.value,
                name=str(session_id),
                puzzle=puzzle,
                created_at=NOW,
                updated_at=NOW,
            )
        )
        await self.store(
            *(
                SolveModel(
                    id=uuid4(),
                    user_id=user_id.value,
                    session_id=session_id,
                    duration_ms=duration_ms,
                    penalty="NONE",
                    solved_at=NOW + timedelta(minutes=index),
                    created_at=NOW,
                    updated_at=NOW,
                )
                for index, duration_ms in enumerate(durations_ms)
            )
        )

    async def json(self, method: str, path: str, **kwargs: Any) -> Any:
        response = await self.request(method, path, **kwargs)
        assert response.is_success, response.text
        return response.json() if response.content else None

    async def status(self, method: str, path: str, **kwargs: Any) -> int:
        return (await self.request(method, path, **kwargs)).status_code


@asynccontextmanager
async def community_api(sessions: Sessions) -> AsyncIterator[CommunityApi]:
    async def session() -> AsyncIterator[AsyncSession]:
        async with sessions() as opened:
            yield opened

    transport = httpx2.ASGITransport(app=api_app)
    async with CommunityApi(
        transport=transport, base_url="http://test/api/v1/"
    ) as client:
        client.sessions = sessions
        api_app.dependency_overrides[get_session] = session
        api_app.dependency_overrides[get_current_user] = lambda: client.user
        api_app.dependency_overrides[get_optional_user] = lambda: client.user
        limiter.reset()
        try:
            yield client
        finally:
            limiter.reset()
            api_app.dependency_overrides.pop(get_session, None)
            api_app.dependency_overrides.pop(get_current_user, None)
            api_app.dependency_overrides.pop(get_optional_user, None)
