"""Helpers of the identity tests that use PostgreSQL."""

from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.modules.identity.infrastructure.models import UserModel
from src.modules.user_profiles.application.account_profiles import (
    UserProfilesAccountProfiles,
)
from src.modules.user_profiles.infrastructure.repositories import (
    SqlAlchemyUserProfileRepository,
)


def account_profiles(session: AsyncSession) -> UserProfilesAccountProfiles:
    return UserProfilesAccountProfiles(SqlAlchemyUserProfileRepository(session))


class CapturingEmailProvider:
    def __init__(self) -> None:
        self.emails: list[tuple[str, str, str]] = []

    async def send(
        self,
        recipient: str,
        subject: str,
        body: str,
        unsubscribe_url: str | None = None,
    ) -> None:
        self.emails.append((recipient, subject, body))


async def create_unverified_user(
    session_factory: async_sessionmaker[AsyncSession],
    email: str,
) -> UUID:
    user_id = uuid4()
    now = datetime.now(UTC)
    async with session_factory() as session:
        async with session.begin():
            session.add(
                UserModel(
                    id=user_id,
                    email=email,
                    password_hash="$argon2id$test",
                    is_active=True,
                    is_verified=False,
                    created_at=now,
                    updated_at=now,
                )
            )
    return user_id
