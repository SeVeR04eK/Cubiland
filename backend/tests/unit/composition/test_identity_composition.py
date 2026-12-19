import asyncio
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from sqlalchemy.exc import IntegrityError

from src.composition.identity import build_identity_unit_of_work
from src.modules.identity.application.auth_service import IdentityAuthService
from src.modules.identity.application.exceptions import UsernameUnavailableError
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.infrastructure.models import UserModel
from src.modules.identity.infrastructure.unit_of_work import (
    SqlAlchemyIdentityUnitOfWork,
)
from src.modules.user_profiles.application.account_profiles import (
    UserProfilesAccountProfiles,
)
from src.modules.user_profiles.infrastructure.models import UserProfileModel


class _DbError:
    def __init__(self, constraint_name: str) -> None:
        self.driver_exception = SimpleNamespace(constraint_name=constraint_name)


class _RecordingTransaction:
    def __init__(self) -> None:
        self.committed = False
        self.rolled_back = False

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, traceback) -> bool:
        if exc_type is None:
            self.committed = True
        else:
            self.rolled_back = True
        return False


class _UsernameRaceSession:
    """Session whose profile INSERT loses a concurrent username race."""

    def __init__(self) -> None:
        self.transaction = _RecordingTransaction()
        self.added: list[object] = []

    def begin(self) -> _RecordingTransaction:
        return self.transaction

    def add(self, instance: object) -> None:
        self.added.append(instance)

    async def flush(self) -> None:
        if any(isinstance(item, UserProfileModel) for item in self.added):
            raise IntegrityError(
                "insert",
                {},
                _DbError("uq_user_profile_profiles_username"),
            )

    async def scalar(self, _statement) -> None:
        # Both fast-path checks (email and username) see nothing: the
        # competing registration has not committed yet.
        return None


class _Hasher:
    def hash(self, password: str) -> PasswordHash:
        return PasswordHash(f"hashed:{password}")


class _EmailProvider:
    def __init__(self) -> None:
        self.emails: list[tuple[str, str, str]] = []

    async def send(self, recipient: str, subject: str, body: str) -> None:
        self.emails.append((recipient, subject, body))


def test_composition_binds_profiles_to_the_identity_session() -> None:
    session = _UsernameRaceSession()

    unit_of_work = build_identity_unit_of_work(session)

    assert isinstance(unit_of_work, SqlAlchemyIdentityUnitOfWork)
    assert isinstance(unit_of_work.profiles, UserProfilesAccountProfiles)
    assert unit_of_work.profiles._profiles._session is session


def test_registration_username_race_rolls_back_account_and_profile_together() -> None:
    session = _UsernameRaceSession()
    emails = _EmailProvider()
    service = IdentityAuthService(
        unit_of_work=build_identity_unit_of_work(session),
        password_hasher=_Hasher(),
        token_service=SimpleNamespace(),
        refresh_token_service=SimpleNamespace(),
        config=SimpleNamespace(
            access_token_lifetime=timedelta(minutes=15),
            refresh_token_lifetime=timedelta(days=30),
        ),
        clock=SimpleNamespace(now=lambda: datetime(2026, 12, 1, tzinfo=UTC)),
        email_provider=emails,
    )

    with pytest.raises(UsernameUnavailableError):
        asyncio.run(
            service.register(
                "new-player@example.com",
                "long passphrase",
                "new_player",
                None,
            )
        )

    # The account row was written in the same transaction as the profile and
    # is rolled back with it; nothing after the profile write ran.
    assert session.transaction.rolled_back is True
    assert session.transaction.committed is False
    assert [type(item) for item in session.added] == [UserModel, UserProfileModel]
    assert emails.emails == []
