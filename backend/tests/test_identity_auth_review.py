import ast
import asyncio
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import jwt
import pytest
from fastapi import HTTPException
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import IntegrityError

from src.core.config import PROJECT_ROOT
from src.modules.identity.application.auth_service import (
    AuthenticationResult,
    IdentityAuthService,
)
from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    CompromisedPasswordCheckUnavailableError,
    EmailAlreadyExistsError,
    InvalidAccessTokenError,
    InvalidCredentialsError,
    InvalidPasswordError,
    InvalidRefreshSessionError,
    LoginRateLimitExceededError,
)
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.domain.value_objects.user_id import UserId
from src.modules.identity.infrastructure.models import (
    RefreshSessionModel,
    RoleModel,
    UserModel,
    UserRoleModel,
)
from src.modules.identity.infrastructure.password_hasher import (
    Argon2IdPasswordHasher,
)
from src.modules.identity.infrastructure.repositories import (
    SqlAlchemyRefreshSessionRepository,
)
from src.modules.identity.infrastructure.token_service import JwtAccessTokenService
from src.modules.identity.infrastructure.unit_of_work import (
    SqlAlchemyIdentityUnitOfWork,
)
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    require_role,
    session_is_valid,
)
from src.modules.user_profiles.domain.exceptions import UsernameAlreadyExistsError
from src.modules.user_profiles.infrastructure.models import UserProfileModel
from src.modules.user_profiles.infrastructure.repositories import (
    SqlAlchemyUserProfileRepository,
)

NOW = datetime(2026, 11, 29, 12, 0, tzinfo=UTC)
USER_ID = UserId.new()
FAMILY_ID = uuid4()


class FakeRefreshTokens:
    def generate(self) -> str:
        return f"generated-{uuid4()}"

    @staticmethod
    def hash(value: str) -> str:
        return f"hash:{value}"


class FakePasswordHasher:
    def hash(self, password: str) -> PasswordHash:
        return PasswordHash(f"hashed:{password}")

    @staticmethod
    def verify(password: str, password_hash: PasswordHash) -> bool:
        return password_hash.value == f"hashed:{password}"

    @staticmethod
    def needs_rehash(_password_hash: PasswordHash) -> bool:
        return False


class FakeAccessTokens:
    @staticmethod
    def create_access_token(_user_id: UserId, session_id: str) -> str:
        return f"access:{session_id}"

    @staticmethod
    def decode_access_token(_token: str) -> dict[str, object]:
        return {}


class FakeUsers:
    def __init__(self, user: User) -> None:
        self.user = user

    async def get_by_id(self, _user_id: UserId) -> User:
        return self.user

    async def get_by_email(self, _email: Email) -> User:
        return self.user

    async def add(self, _user: User) -> None:
        return None

    async def update(self, _user: User) -> None:
        return None

    async def delete(self, _user_id: UserId) -> None:
        return None

    async def get_roles(self, _user_id: UserId) -> tuple[Role, ...]:
        return (Role.USER,)

    async def assign_role(self, _user_id: UserId, _role: Role) -> None:
        return None


class FakeProfiles:
    def __init__(self) -> None:
        self.added = []

    async def get_by_username(self, _username: object) -> None:
        return None

    async def add(self, profile: object) -> None:
        self.added.append(profile)


class RegistrationUsers(FakeUsers):
    def __init__(self) -> None:
        self.added = []
        self.assigned = []
        self.user = None

    async def get_by_email(self, _email: Email) -> None:
        return None

    async def add(self, user: User) -> None:
        self.added.append(user)
        self.user = user

    async def get_by_id(self, _user_id: UserId) -> User:
        assert self.user is not None
        return self.user

    async def assign_role(self, user_id: UserId, role: Role) -> None:
        self.assigned.append((user_id, role))


class FakeSessions:
    def __init__(self, sessions: list[RefreshSession]) -> None:
        self.records = {record.token_hash: record for record in sessions}
        self.by_id = {record.id: record for record in sessions}

    async def get_by_id(self, session_id):
        return self.by_id.get(session_id)

    async def get_by_token_hash(self, token_hash):
        return self.records.get(token_hash)

    async def get_by_token_hash_for_update(self, token_hash):
        return self.records.get(token_hash)

    async def add(self, session):
        self.records[session.token_hash] = session
        self.by_id[session.id] = session

    async def revoke(self, session_id, *, replaced_by_session_id=None):
        record = self.by_id.get(session_id)
        if record is None or record.revoked_at is not None:
            return False
        revoked = RefreshSession(
            record.id,
            record.user_id,
            record.token_hash,
            record.token_family_id,
            record.expires_at,
            created_at=record.created_at,
            revoked_at=NOW,
            replaced_by_session_id=replaced_by_session_id,
        )
        self.by_id[session_id] = revoked
        self.records[record.token_hash] = revoked
        return True

    async def revoke_family(self, family_id):
        for record in list(self.by_id.values()):
            if record.token_family_id == family_id and record.revoked_at is None:
                await self.revoke(record.id)

    async def revoke_user_sessions(self, user_id):
        count = 0
        for record in list(self.by_id.values()):
            if record.user_id == user_id:
                if await self.revoke(record.id):
                    count += 1
        return count


class FakeUnitOfWork:
    def __init__(self, users, sessions, profiles=None) -> None:
        self.users = users
        self.sessions = sessions
        self.profiles = profiles or FakeProfiles()
        self.lock = asyncio.Lock()
        self.commits = 0

    @asynccontextmanager
    async def transaction(self):
        async with self.lock:
            yield self
            self.commits += 1


class FakeClock:
    @staticmethod
    def now() -> datetime:
        return NOW


def _service(sessions: list[RefreshSession]):
    user = User.create(
        Email("player@example.com"),
        PasswordHash("hash"),
        user_id=USER_ID,
        created_at=NOW,
    )
    user.verify_email(at=NOW)
    work = FakeUnitOfWork(FakeUsers(user), FakeSessions(sessions))
    service = IdentityAuthService(
        unit_of_work=work,
        password_hasher=FakePasswordHasher(),
        token_service=FakeAccessTokens(),
        refresh_token_service=FakeRefreshTokens(),
        config=SimpleNamespace(
            access_token_lifetime=timedelta(minutes=15),
            refresh_token_lifetime=timedelta(days=30),
        ),
        clock=FakeClock(),
    )
    return service, work


def _session(
    token: str,
    *,
    revoked_at: datetime | None = None,
    expires_at: datetime | None = None,
) -> RefreshSession:
    return RefreshSession(
        uuid4(),
        USER_ID,
        f"hash:{token}",
        FAMILY_ID,
        expires_at or NOW + timedelta(days=1),
        created_at=NOW - timedelta(days=1),
        revoked_at=revoked_at,
    )


def test_refresh_reuse_commits_family_revocation_before_rejecting() -> None:
    stale = _session("old", revoked_at=NOW - timedelta(minutes=1))
    active = _session("current")
    service, work = _service([stale, active])

    with pytest.raises(InvalidRefreshSessionError):
        asyncio.run(service.refresh("old"))

    assert work.commits == 1
    assert all(record.revoked_at is not None for record in work.sessions.by_id.values())


def test_concurrent_refresh_only_rotates_once_then_revokes_reused_family() -> None:
    service, work = _service([_session("old")])

    async def refresh_twice():
        return await asyncio.gather(
            service.refresh("old"),
            service.refresh("old"),
            return_exceptions=True,
        )

    results = asyncio.run(refresh_twice())

    assert sum(isinstance(item, AuthenticationResult) for item in results) == 1
    assert sum(isinstance(item, InvalidRefreshSessionError) for item in results) == 1
    assert work.commits == 2
    assert all(record.revoked_at is not None for record in work.sessions.by_id.values())


def test_expired_refresh_revocation_is_committed_before_rejection() -> None:
    expired = _session("expired", expires_at=NOW - timedelta(seconds=1))
    service, work = _service([expired])

    with pytest.raises(InvalidRefreshSessionError):
        asyncio.run(service.refresh("expired"))

    assert work.commits == 1
    assert work.sessions.by_id[expired.id].revoked_at == NOW


def test_logout_revokes_valid_session_and_reports_result() -> None:
    active = _session("logout-token")
    service, work = _service([active])

    revoked = asyncio.run(service.logout("logout-token"))

    assert revoked is True
    assert work.commits == 1
    assert work.sessions.by_id[active.id].revoked_at == NOW


def test_logout_without_valid_session_reports_no_revocation() -> None:
    service, work = _service([])

    revoked = asyncio.run(service.logout("unknown-token"))

    assert revoked is False
    assert work.commits == 1


def test_logout_all_revokes_only_authenticated_users_sessions() -> None:
    own = _session("own")
    other_user_id = UserId.new()
    other = RefreshSession(
        uuid4(),
        other_user_id,
        "hash:other",
        uuid4(),
        NOW + timedelta(days=1),
        created_at=NOW,
    )
    service, work = _service([own, other])

    count = asyncio.run(service.logout_all(USER_ID))

    assert count == 1
    assert work.commits == 1
    assert work.sessions.by_id[own.id].revoked_at == NOW
    assert work.sessions.by_id[other.id].revoked_at is None


def test_registration_creates_account_and_profile_in_one_transaction() -> None:
    users = RegistrationUsers()
    profiles = FakeProfiles()
    work = FakeUnitOfWork(users, FakeSessions([]), profiles)
    service = IdentityAuthService(
        unit_of_work=work,
        password_hasher=FakePasswordHasher(),
        token_service=FakeAccessTokens(),
        refresh_token_service=FakeRefreshTokens(),
        config=SimpleNamespace(
            access_token_lifetime=timedelta(minutes=15),
            refresh_token_lifetime=timedelta(days=30),
        ),
        clock=FakeClock(),
    )

    user, profile = asyncio.run(
        service.register(
            "player@example.com",
            "long passphrase",
            "player_one",
            "Player One",
        )
    )

    assert work.commits == 1
    assert users.added == [user]
    assert profiles.added == [profile]
    assert users.assigned == [(user.id, Role.USER)]


class CompromisedChecker:
    def __init__(self, compromised: bool) -> None:
        self.compromised = compromised

    async def is_compromised(self, _password: str) -> bool:
        return self.compromised


def test_registration_rejects_known_compromised_password_before_create() -> None:
    users = RegistrationUsers()
    work = FakeUnitOfWork(users, FakeSessions([]), FakeProfiles())
    service = IdentityAuthService(
        unit_of_work=work,
        password_hasher=FakePasswordHasher(),
        token_service=FakeAccessTokens(),
        refresh_token_service=FakeRefreshTokens(),
        config=SimpleNamespace(
            access_token_lifetime=timedelta(minutes=15),
            refresh_token_lifetime=timedelta(days=30),
        ),
        clock=FakeClock(),
        compromised_password_checker=CompromisedChecker(compromised=True),
    )

    with pytest.raises(InvalidPasswordError):
        asyncio.run(
            service.register(
                "player@example.com",
                "known breach password",
                "player_one",
                None,
            )
        )

    assert users.added == []
    assert work.commits == 0


class FakeLoginThrottle:
    def __init__(self) -> None:
        self.failures: dict[str, int] = {}
        self.limited = set()

    async def is_limited(self, email: str, client_ip: str) -> bool:
        return email.casefold() in self.limited

    async def record_failure(self, email: str, client_ip: str) -> None:
        key = email.strip().casefold()
        self.failures[key] = self.failures.get(key, 0) + 1
        if self.failures[key] >= 5:
            self.limited.add(key)

    async def clear(self, email: str, client_ip: str) -> None:
        key = email.strip().casefold()
        self.failures.pop(key, None)
        self.limited.discard(key)


def test_login_records_failures_and_eventually_throttles_account() -> None:
    service, _work = _service([])
    throttle = FakeLoginThrottle()
    service._account_login_throttle = throttle

    for _ in range(5):
        with pytest.raises(InvalidCredentialsError):
            asyncio.run(service.login("player@example.com", "wrong password", client_ip="127.0.0.1"))

    with pytest.raises(LoginRateLimitExceededError):
        asyncio.run(service.login("player@example.com", "wrong password", client_ip="127.0.0.1"))


def test_successful_login_clears_account_throttle() -> None:
    service, _work = _service([])
    service._unit_of_work.users.user.change_password_hash(PasswordHash("hashed:secret"))
    throttle = FakeLoginThrottle()
    throttle.failures["player@example.com"] = 4
    throttle.limited.clear()
    service._account_login_throttle = throttle

    service._account_login_throttle = throttle
    asyncio.run(service.login("player@example.com", "secret", client_ip="127.0.0.1"))

    assert "player@example.com" not in throttle.failures


class UnavailableCompromisedChecker:
    async def is_compromised(self, _password: str) -> bool:
        raise CompromisedPasswordCheckUnavailableError()


def test_registration_fails_closed_when_compromise_provider_is_unavailable() -> None:
    users = RegistrationUsers()
    work = FakeUnitOfWork(users, FakeSessions([]), FakeProfiles())
    service = IdentityAuthService(
        unit_of_work=work,
        password_hasher=FakePasswordHasher(),
        token_service=FakeAccessTokens(),
        refresh_token_service=FakeRefreshTokens(),
        config=SimpleNamespace(
            access_token_lifetime=timedelta(minutes=15),
            refresh_token_lifetime=timedelta(days=30),
        ),
        clock=FakeClock(),
        compromised_password_checker=UnavailableCompromisedChecker(),
    )

    with pytest.raises(CompromisedPasswordCheckUnavailableError):
        asyncio.run(
            service.register(
                "player@example.com",
                "secure passphrase",
                "player_one",
                None,
            )
        )

    assert users.added == []
    assert work.commits == 0


def test_identity_application_has_no_infrastructure_or_framework_imports() -> None:
    application = PROJECT_ROOT / "src" / "modules" / "identity" / "application"
    forbidden = ("sqlalchemy", "src.infrastructure", "src.core.config")

    for path in application.glob("*.py"):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        imports = [
            node.module or ""
            for node in ast.walk(tree)
            if isinstance(node, ast.ImportFrom)
        ]
        imports.extend(
            alias.name
            for node in ast.walk(tree)
            if isinstance(node, ast.Import)
            for alias in node.names
        )
        assert not any(
            imported == prefix or imported.startswith(f"{prefix}.")
            for imported in imports
            for prefix in forbidden
        ), path.name


def test_access_token_has_documented_claims_and_rejects_malformed_claim_types() -> None:
    token_service = JwtAccessTokenService(
        "test-secret-that-is-at-least-thirty-two-bytes",
        "cubiland",
        "cubiland-api",
        timedelta(minutes=15),
    )
    token = token_service.create_access_token(USER_ID, str(uuid4()))
    claims = token_service.decode_access_token(token)

    assert {"sub", "sid", "iss", "aud", "iat", "exp", "jti"} <= claims.keys()
    assert "roles" not in claims

    malformed = jwt.encode(
        {
            "sub": str(USER_ID.value),
            "sid": 42,
            "iss": "cubiland",
            "aud": "cubiland-api",
            "iat": int(NOW.timestamp()),
            "exp": int((NOW + timedelta(minutes=15)).timestamp()),
            "jti": str(uuid4()),
        },
        "test-secret-that-is-at-least-thirty-two-bytes",
        algorithm="HS256",
    )
    with pytest.raises(InvalidAccessTokenError):
        token_service.decode_access_token(malformed)

    expired = jwt.encode(
        {
            "sub": str(USER_ID.value),
            "sid": str(uuid4()),
            "iss": "cubiland",
            "aud": "cubiland-api",
            "iat": int((NOW - timedelta(minutes=16)).timestamp()),
            "exp": int((NOW - timedelta(minutes=1)).timestamp()),
            "jti": str(uuid4()),
        },
        "test-secret-that-is-at-least-thirty-two-bytes",
        algorithm="HS256",
    )
    with pytest.raises(InvalidAccessTokenError):
        token_service.decode_access_token(expired)

    invalid_signature = JwtAccessTokenService(
        "another-test-secret-that-is-at-least-thirty-two-bytes",
        "cubiland",
        "cubiland-api",
        timedelta(minutes=15),
    )
    with pytest.raises(InvalidAccessTokenError):
        invalid_signature.decode_access_token(token)


@pytest.mark.parametrize(
    ("owner", "revoked", "expires", "expected"),
    [
        (USER_ID, None, NOW + timedelta(seconds=1), True),
        (UserId.new(), None, NOW + timedelta(seconds=1), False),
        (USER_ID, NOW - timedelta(seconds=1), NOW + timedelta(seconds=1), False),
        (USER_ID, None, NOW, False),
    ],
)
def test_access_session_must_match_owner_and_be_active(
    owner: UserId,
    revoked: datetime | None,
    expires: datetime,
    expected: bool,
) -> None:
    session = RefreshSession(
        uuid4(),
        owner,
        "token-hash",
        FAMILY_ID,
        expires,
        created_at=NOW - timedelta(days=1),
        revoked_at=revoked,
    )

    assert session_is_valid(session, USER_ID, NOW) is expected


def test_missing_access_session_is_invalid() -> None:
    assert session_is_valid(None, USER_ID, NOW) is False


def test_require_role_accepts_matching_postgres_loaded_role() -> None:
    user = AuthenticatedUser(id=USER_ID, roles=(Role.ADMIN,))
    dependency = require_role(Role.ADMIN)

    assert asyncio.run(dependency(user)) is user


def test_require_role_rejects_missing_required_role() -> None:
    user = AuthenticatedUser(id=USER_ID, roles=(Role.USER,))
    dependency = require_role(Role.ADMIN)

    with pytest.raises(HTTPException) as error:
        asyncio.run(dependency(user))

    assert error.value.status_code == 403


def test_real_argon2_outdated_hash_is_detected_and_replaced() -> None:
    password = "long passphrase"
    outdated = Argon2IdPasswordHasher.__new__(Argon2IdPasswordHasher)
    from argon2 import PasswordHasher as Argon2PasswordHasher
    from argon2.low_level import Type

    outdated._hasher = Argon2PasswordHasher(
        time_cost=1,
        memory_cost=1024,
        parallelism=1,
        hash_len=32,
        salt_len=16,
        type=Type.ID,
    )
    old_hash = PasswordHash(outdated._hasher.hash(password))

    current = Argon2IdPasswordHasher()
    assert outdated.verify(password, old_hash) is True
    assert current.needs_rehash(old_hash) is True

    replacement = current.hash(password)
    assert replacement.value != old_hash.value
    assert current.verify(password, replacement) is True
    assert current.needs_rehash(replacement) is False


def test_real_argon2_failed_login_does_not_need_rehash_trigger_from_auth_service() -> (
    None
):
    password = "long passphrase"
    wrong_password = "wrong passphrase"
    hasher = Argon2IdPasswordHasher()
    old_hash = hasher.hash(password)

    assert hasher.verify(wrong_password, old_hash) is False


def test_refresh_lookup_uses_a_database_row_lock() -> None:
    database_session = SimpleNamespace(scalar=AsyncMock(return_value=None))
    repository = SqlAlchemyRefreshSessionRepository(database_session)

    asyncio.run(repository.get_by_token_hash_for_update("token-hash"))

    query = database_session.scalar.await_args.args[0]
    assert "FOR UPDATE" in str(query.compile(dialect=postgresql.dialect()))


class _DbError:
    def __init__(self, constraint_name: str) -> None:
        self.diag = SimpleNamespace(constraint_name=constraint_name)


class _BrokenTransaction:
    def __init__(self, constraint_name: str) -> None:
        self.error = IntegrityError(
            "insert",
            {},
            _DbError(constraint_name),
        )
        self.rolled_back = False

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, traceback):
        self.rolled_back = True
        raise self.error


class _BrokenSession:
    def __init__(self, constraint_name: str) -> None:
        self.transaction = _BrokenTransaction(constraint_name)

    def begin(self):
        return self.transaction


class _RegistrationDatabaseSession(_BrokenSession):
    def __init__(self) -> None:
        super().__init__("uq_user_profile_profiles_username")
        self.added = []
        self.select_count = 0

    def add(self, instance) -> None:
        self.added.append(instance)

    async def scalar(self, _statement):
        self.select_count += 1
        if self.select_count == 3:
            return RoleModel(id=1, name=Role.USER.value)
        return None


def test_registration_unique_race_rolls_back_account_and_profile_together() -> None:
    database_session = _RegistrationDatabaseSession()
    unit_of_work = SqlAlchemyIdentityUnitOfWork(
        database_session,
        SqlAlchemyUserProfileRepository(database_session),
    )
    service = IdentityAuthService(
        unit_of_work=unit_of_work,
        password_hasher=FakePasswordHasher(),
        token_service=FakeAccessTokens(),
        refresh_token_service=FakeRefreshTokens(),
        config=SimpleNamespace(
            access_token_lifetime=timedelta(minutes=15),
            refresh_token_lifetime=timedelta(days=30),
        ),
        clock=FakeClock(),
    )

    with pytest.raises(UsernameAlreadyExistsError):
        asyncio.run(
            service.register(
                "new-player@example.com",
                "long passphrase",
                "new_player",
                None,
            )
        )

    assert database_session.transaction.rolled_back is True
    assert any(isinstance(item, UserModel) for item in database_session.added)
    assert any(isinstance(item, UserRoleModel) for item in database_session.added)
    assert any(isinstance(item, UserProfileModel) for item in database_session.added)


@pytest.mark.parametrize(
    ("constraint", "expected_error"),
    [
        ("uq_identity_users_email", EmailAlreadyExistsError),
        (
            "uq_user_profile_profiles_username",
            UsernameAlreadyExistsError,
        ),
    ],
)
def test_database_unique_constraints_are_mapped_after_atomic_rollback(
    constraint: str,
    expected_error: type[Exception],
) -> None:
    database_session = _BrokenSession(constraint)
    unit_of_work = SqlAlchemyIdentityUnitOfWork(database_session, FakeProfiles())

    with pytest.raises(expected_error):

        async def open_transaction() -> None:
            async with unit_of_work.transaction():
                pass

        asyncio.run(open_transaction())

    assert database_session.transaction.rolled_back is True


def test_identity_tables_keep_uniqueness_at_database_boundary() -> None:
    user_uniques = {
        constraint.name
        for constraint in UserModel.__table__.constraints
        if constraint.__class__.__name__ == "UniqueConstraint"
    }
    profile_uniques = {
        constraint.name
        for constraint in UserProfileModel.__table__.constraints
        if constraint.__class__.__name__ == "UniqueConstraint"
    }
    refresh_uniques = {
        constraint.name
        for constraint in RefreshSessionModel.__table__.constraints
        if constraint.__class__.__name__ == "UniqueConstraint"
    }

    assert "uq_identity_users_email" in user_uniques
    assert "uq_user_profile_profiles_username" in profile_uniques
    assert "uq_identity_refresh_sessions_token_hash" in refresh_uniques
