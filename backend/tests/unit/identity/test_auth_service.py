import ast
import asyncio
import hashlib
import re
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import jwt
import pytest
import structlog
from cryptography.fernet import Fernet
from fastapi import HTTPException, Response
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import IntegrityError
from structlog.testing import capture_logs

from src.core.paths import BACKEND_ROOT
from src.modules.identity.application import email_delivery as email_delivery_module
from src.modules.identity.application.auth_service import (
    AuthenticationResult,
    IdentityAuthService,
)
from src.modules.identity.application.email_delivery import EmailOutboxDispatcher
from src.modules.identity.application.email_outbox import EmailDeliveryMessage
from src.modules.identity.application.email_verification_email import (
    build_email_verification_url,
    render_email_verification_email,
)
from src.modules.identity.application.exceptions import (
    EmailDeliveryError,
    EmailOutboxPayloadDecryptionError,
    PermanentEmailDeliveryError,
)
from src.modules.identity.domain.entities.email_verification_token import (
    EmailVerificationToken,
)
from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    CompromisedPasswordCheckUnavailableError,
    EmailAlreadyExistsError,
    InactiveUserError,
    InvalidAccessTokenError,
    InvalidCredentialsError,
    InvalidEmailVerificationTokenError,
    InvalidPasswordError,
    InvalidRefreshSessionError,
    LoginRateLimitExceededError,
    UnverifiedUserError,
)
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.domain.value_objects.user_id import UserId
from src.modules.identity.infrastructure.email_outbox_repository import (
    SqlAlchemyEmailOutboxRepository,
)
from src.modules.identity.infrastructure.models import (
    EmailOutboxModel,
    EmailVerificationTokenModel,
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
from src.modules.identity.presentation.router import logout_all
from src.modules.user_profiles.domain import Username, UserProfile
from src.modules.user_profiles.domain.exceptions import (
    InvalidUserProfileError,
    UsernameAlreadyExistsError,
)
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
    def __init__(self) -> None:
        self.rehash_required = False

    def hash(self, password: str) -> PasswordHash:
        return PasswordHash(f"hashed:{password}")

    @staticmethod
    def verify(password: str, password_hash: PasswordHash) -> bool:
        return password_hash.value == f"hashed:{password}"

    def needs_rehash(self, _password_hash: PasswordHash) -> bool:
        return self.rehash_required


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
        self.email_lookups: list[Email] = []
        self.username_lookups: list[Username] = []
        self.locked_username_lookups: list[Username] = []
        self.locked_id_lookups: list[UserId] = []

    async def get_by_id(self, _user_id: UserId) -> User | None:
        return self.user

    async def get_by_id_for_update(self, user_id: UserId) -> User | None:
        self.locked_id_lookups.append(user_id)
        return await self.get_by_id(user_id)

    async def get_by_email(self, email: Email) -> User | None:
        self.email_lookups.append(email)
        return self.user

    async def get_by_email_for_update(self, email: Email) -> User | None:
        return await self.get_by_email(email)

    async def get_by_username(self, username: Username) -> User | None:
        self.username_lookups.append(username)
        if self.user is None or self.user_profile_username != username:
            return None
        return self.user

    async def get_by_username_for_update(self, username: Username) -> User | None:
        self.locked_username_lookups.append(username)
        if self.user is None or self.user_profile_username != username:
            return None
        return self.user

    @property
    def user_profile_username(self) -> Username:
        return Username("player_one")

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


class FakeEmailVerificationTokens:
    def __init__(self) -> None:
        self.records: dict[str, EmailVerificationToken] = {}

    async def get_by_token_hash_for_update(self, token_hash: str):
        return self.records.get(token_hash)

    async def get_user_id_by_token_hash(self, token_hash: str) -> UserId | None:
        token = self.records.get(token_hash)
        return token.user_id if token is not None else None

    async def invalidate_unused_for_user(
        self,
        user_id: UserId,
        *,
        at: datetime,
    ) -> None:
        for token in self.records.values():
            if token.user_id == user_id and token.consumed_at is None:
                token.invalidate(at=at)

    async def add(self, token: EmailVerificationToken) -> None:
        self.records[token.token_hash] = token

    async def update(self, token: EmailVerificationToken) -> None:
        self.records[token.token_hash] = token


class FakeEmailOutbox:
    def __init__(self) -> None:
        self.records: dict[object, dict[str, object]] = {}

    async def add(self, message: EmailDeliveryMessage) -> None:
        self.records[message.id] = {
            "message": message,
            "last_attempt_at": None,
            "sent_at": None,
            "attempt_count": 0,
            "status": "pending",
            "available_at": NOW,
            "lease_token": None,
            "lease_expires_at": None,
            "failed_at": None,
        }

    async def list_pending_ids(self, limit: int, *, at):
        return [
            message_id
            for message_id, record in list(self.records.items())[:limit]
            if (record["status"] == "pending" and record["available_at"] <= at)
            or (record["status"] == "processing" and record["lease_expires_at"] <= at)
        ]

    async def claim(self, message_id, *, at, lease, lease_token):
        record = self.records.get(message_id)
        if record is None or not (
            record["status"] == "pending"
            and record["available_at"] <= at
            or record["status"] == "processing"
            and record["lease_expires_at"] <= at
        ):
            return None
        record["last_attempt_at"] = at
        record["attempt_count"] += 1
        record["status"] = "processing"
        record["lease_token"] = lease_token
        record["lease_expires_at"] = at + lease
        message = record["message"]
        return EmailDeliveryMessage(
            message.id,
            message.user_id,
            message.recipient,
            message.subject,
            message.body,
            attempt_count=record["attempt_count"],
        )

    async def mark_sent(self, message_id, *, at, lease_token) -> bool:
        record = self.records[message_id]
        if (
            record["status"] != "processing"
            or record["lease_token"] != lease_token
            or record["lease_expires_at"] <= at
        ):
            return False
        record["sent_at"] = at
        record["status"] = "sent"
        record["lease_token"] = None
        record["lease_expires_at"] = None
        return True

    async def record_failure(
        self,
        message_id,
        *,
        at,
        lease_token,
        next_attempt_at,
        error_code,
    ) -> bool:
        record = self.records[message_id]
        if (
            record["status"] != "processing"
            or record["lease_token"] != lease_token
            or record["lease_expires_at"] <= at
        ):
            return False
        record["status"] = "pending" if next_attempt_at is not None else "failed"
        record["available_at"] = next_attempt_at or at
        record["failed_at"] = None if next_attempt_at is not None else at
        record["last_error_code"] = error_code
        record["lease_token"] = None
        record["lease_expires_at"] = None
        return True


class CapturingEmailProvider:
    def __init__(self) -> None:
        self.emails = []

    async def send(self, recipient: str, subject: str, body: str) -> None:
        self.emails.append((recipient, subject, body))


class RegistrationUsers(FakeUsers):
    def __init__(self) -> None:
        self.added = []
        self.assigned = []
        self.email_lookups = []
        self.username_lookups = []
        self.locked_username_lookups = []
        self.locked_id_lookups = []
        self.user = None

    async def get_by_email(self, email: Email) -> User | None:
        if self.user is not None and self.user.email == email:
            return self.user
        return None

    async def add(self, user: User) -> None:
        self.added.append(user)
        self.user = user

    async def get_by_id(self, _user_id: UserId) -> User | None:
        assert self.user is not None
        return self.user

    async def get_by_username(self, username: Username) -> User | None:
        self.username_lookups.append(username)
        return self.user

    async def assign_role(self, user_id: UserId, role: Role) -> None:
        self.assigned.append((user_id, role))


class FakeSessions:
    def __init__(self, sessions: list[RefreshSession]) -> None:
        self.records = {record.token_hash: record for record in sessions}
        self.by_id = {record.id: record for record in sessions}
        self.lookup_events: list[str] = []

    async def get_by_id(self, session_id):
        return self.by_id.get(session_id)

    async def get_by_token_hash(self, token_hash):
        self.lookup_events.append("unlocked")
        return self.records.get(token_hash)

    async def get_by_token_hash_for_update(self, token_hash):
        self.lookup_events.append("locked")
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

    async def revoke_active_descendant(self, session_id):
        record = self.by_id.get(session_id)
        while record is not None and record.replaced_by_session_id is not None:
            record = self.by_id.get(record.replaced_by_session_id)
            if record is not None and record.revoked_at is None:
                return await self.revoke(record.id)
        return False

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
        self.email_verification_tokens = FakeEmailVerificationTokens()
        self.email_outbox = FakeEmailOutbox()
        self.lock = asyncio.Lock()
        self.commits = 0
        self.flushes = 0
        self.transaction_number = 0

    async def flush(self) -> None:
        self.flushes += 1

    @asynccontextmanager
    async def transaction(self):
        async with self.lock:
            self.transaction_number += 1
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


def test_refresh_rechecks_expiry_after_waiting_for_user_lock() -> None:
    session = _session("expires-while-waiting", expires_at=NOW + timedelta(seconds=1))
    service, work = _service([session])
    clock_value = [NOW]
    service._clock = lambda: clock_value[0]

    async def exercise() -> None:
        lock_requested = asyncio.Event()
        release_user_lock = asyncio.Event()
        original_lock = work.users.get_by_id_for_update

        async def hold_user_lock(user_id: UserId):
            lock_requested.set()
            await release_user_lock.wait()
            return await original_lock(user_id)

        work.users.get_by_id_for_update = hold_user_lock
        refresh_task = asyncio.create_task(service.refresh("expires-while-waiting"))
        await asyncio.wait_for(lock_requested.wait(), timeout=5)
        clock_value[0] = NOW + timedelta(seconds=2)
        release_user_lock.set()
        with pytest.raises(InvalidRefreshSessionError):
            await refresh_task

    asyncio.run(exercise())

    assert work.sessions.lookup_events == ["unlocked", "locked"]
    assert len(work.sessions.by_id) == 1
    assert work.sessions.by_id[session.id].revoked_at is not None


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


def test_logout_of_replaced_session_revokes_only_its_active_descendant() -> None:
    active_session = _session("new-token")
    replaced_session = RefreshSession(
        uuid4(),
        USER_ID,
        "hash:old-token",
        FAMILY_ID,
        NOW + timedelta(days=1),
        created_at=NOW - timedelta(days=1),
        revoked_at=NOW,
        replaced_by_session_id=active_session.id,
    )
    other_device = RefreshSession(
        uuid4(),
        USER_ID,
        "hash:other-device",
        uuid4(),
        NOW + timedelta(days=1),
        created_at=NOW,
    )
    service, work = _service([replaced_session, active_session, other_device])

    revoked = asyncio.run(service.logout("old-token"))

    assert revoked is True
    assert work.sessions.by_id[active_session.id].revoked_at == NOW
    assert work.sessions.by_id[other_device.id].revoked_at is None


@pytest.mark.parametrize("display_name", ["x" * 129, "invalid\x00name"])
def test_profile_rejects_invalid_display_name_before_persistence(
    display_name: str,
) -> None:
    with pytest.raises(InvalidUserProfileError):
        UserProfile.create(USER_ID, Username("profile_user"), display_name)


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


def test_logout_all_finishes_authorization_transaction_before_revoking() -> None:
    events: list[str] = []

    class ReadSession:
        async def commit(self) -> None:
            events.append("commit")

    class AuthService:
        async def logout_all(self, _user_id: UserId) -> int:
            events.append("revoke")
            return 0

    response = Response()
    result = asyncio.run(
        logout_all(
            response,
            ReadSession(),
            AuthenticatedUser(USER_ID, (Role.USER,)),
            AuthService(),
            None,
        )
    )

    assert events == ["commit", "revoke"]
    assert result.status_code == 204
    cookie_headers = result.headers.getlist("set-cookie")
    assert len(cookie_headers) == 2
    assert any("cubiland_refresh" in value for value in cookie_headers)
    assert any("cubiland_csrf" in value for value in cookie_headers)


def test_registration_creates_account_and_profile_in_one_transaction() -> None:
    users = RegistrationUsers()
    profiles = FakeProfiles()
    work = FakeUnitOfWork(users, FakeSessions([]), profiles)

    class RecordingProvider(CapturingEmailProvider):
        def __init__(self) -> None:
            super().__init__()
            self.commits_at_send = 0

        async def send(self, recipient: str, subject: str, body: str) -> None:
            self.commits_at_send = work.commits
            await super().send(recipient, subject, body)

    provider = RecordingProvider()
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
        email_provider=provider,
    )
    writes: list[tuple[int, str]] = []
    add_user = users.add
    add_profile = profiles.add
    assign_role = users.assign_role
    add_token = work.email_verification_tokens.add
    add_outbox = work.email_outbox.add

    async def track_user(user) -> None:
        writes.append((work.transaction_number, "user"))
        await add_user(user)

    async def track_profile(profile) -> None:
        writes.append((work.transaction_number, "profile"))
        await add_profile(profile)

    async def track_role(user_id, role) -> None:
        writes.append((work.transaction_number, "role"))
        await assign_role(user_id, role)

    async def track_token(token) -> None:
        writes.append((work.transaction_number, "verification_token"))
        await add_token(token)

    async def track_outbox(message) -> None:
        writes.append((work.transaction_number, "outbox"))
        await add_outbox(message)

    users.add = track_user
    profiles.add = track_profile
    users.assign_role = track_role
    work.email_verification_tokens.add = track_token
    work.email_outbox.add = track_outbox

    user, profile = asyncio.run(
        service.register(
            "player@example.com",
            "long passphrase",
            "player_one",
            "Player One",
        )
    )

    assert work.flushes == 1
    assert users.added == [user]
    assert profiles.added == [profile]
    assert users.assigned == [(user.id, Role.USER)]
    assert len(work.email_verification_tokens.records) == 1
    assert len(work.email_outbox.records) == 1
    assert provider.commits_at_send == 2
    assert len(provider.emails) == 1
    assert next(iter(work.email_outbox.records.values()))["status"] == "sent"
    assert [operation for _, operation in writes] == [
        "user",
        "profile",
        "role",
        "verification_token",
        "outbox",
    ]
    assert len({transaction for transaction, _ in writes}) == 1


@pytest.mark.anyio
async def test_resending_verification_delivers_synchronously_without_celery(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from src.infrastructure.celery_app import email_scheduler

    existing_user = User.create(
        Email("player@example.com"),
        PasswordHash("hash"),
        user_id=USER_ID,
        created_at=NOW,
    )
    users = RegistrationUsers()
    users.user = existing_user
    work = FakeUnitOfWork(users, FakeSessions([]))
    original_token = EmailVerificationToken(
        hashlib.sha256(b"original-token").hexdigest(),
        USER_ID,
        NOW + timedelta(hours=8),
    )
    work.email_verification_tokens.records[original_token.token_hash] = original_token

    class BlockingProvider(CapturingEmailProvider):
        def __init__(self) -> None:
            super().__init__()
            self.started = asyncio.Event()
            self.release = asyncio.Event()
            self.completed = False
            self.commits_at_send = 0

        async def send(self, recipient: str, subject: str, body: str) -> None:
            self.commits_at_send = work.commits
            self.started.set()
            await self.release.wait()
            await super().send(recipient, subject, body)
            self.completed = True

    provider = BlockingProvider()

    def fail_if_scheduled(*_args, **_kwargs) -> None:
        raise AssertionError("Resend must deliver directly, not schedule a task.")

    monkeypatch.setattr(email_scheduler.app, "send_task", fail_if_scheduled)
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
        email_provider=provider,
    )

    operation = asyncio.create_task(service.resend_verification("player@example.com"))
    await provider.started.wait()
    assert not operation.done()
    assert provider.emails == []
    provider.release.set()
    message_id = await operation

    assert users.added == []
    assert message_id is not None
    assert len(work.email_verification_tokens.records) == 2
    assert (
        work.email_verification_tokens.records[original_token.token_hash].consumed_at
        == NOW
    )
    assert work.email_verification_tokens.records[
        original_token.token_hash
    ].expires_at == NOW + timedelta(hours=8)
    fresh_token = next(
        token
        for token_hash, token in work.email_verification_tokens.records.items()
        if token_hash != original_token.token_hash
    )
    assert fresh_token.expires_at == NOW + timedelta(hours=24)
    assert len(provider.emails) == 1
    resend_body = provider.emails[0][2]
    resend_match = re.search(r"/verify-email\?token=([^\s&]+)", resend_body)
    assert resend_match is not None
    assert resend_body == render_email_verification_email(
        build_email_verification_url("http://localhost:3000", resend_match.group(1))
    )
    assert (
        fresh_token.token_hash
        == hashlib.sha256(resend_match.group(1).encode()).hexdigest()
    )
    assert "POST " not in resend_body
    assert provider.completed
    assert provider.commits_at_send == 2
    assert work.email_outbox.records[message_id]["status"] == "sent"


@pytest.mark.anyio
async def test_resend_provider_failure_persists_retryable_outbox_state() -> None:
    existing_user = User.create(
        Email("player@example.com"),
        PasswordHash("hash"),
        user_id=USER_ID,
        created_at=NOW,
    )
    users = RegistrationUsers()
    users.user = existing_user
    work = FakeUnitOfWork(users, FakeSessions([]))

    class FailingProvider:
        async def send(self, recipient: str, subject: str, body: str) -> None:
            raise EmailDeliveryError(error_code="provider_unavailable")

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
        email_provider=FailingProvider(),
    )

    with pytest.raises(EmailDeliveryError) as error:
        await service.resend_verification("player@example.com")

    assert error.value.error_code == "provider_unavailable"
    assert len(work.email_verification_tokens.records) == 1
    record = next(iter(work.email_outbox.records.values()))
    assert record["status"] == "pending"
    assert record["attempt_count"] == 1


def test_email_batch_continues_after_payload_decryption_failure(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    first_id = uuid4()
    second_id = uuid4()
    third_id = uuid4()

    class DecryptionFailureOutbox(FakeEmailOutbox):
        async def list_pending_ids(self, limit: int, *, at):
            return [first_id, second_id, third_id][:limit]

        async def claim(self, message_id, *, at, lease, lease_token):
            if message_id == first_id:
                record = self.records[message_id]
                record["status"] = "processing"
                record["lease_token"] = lease_token
                record["lease_expires_at"] = at + lease
                record["attempt_count"] += 1
                raise EmailOutboxPayloadDecryptionError()
            return await super().claim(
                message_id,
                at=at,
                lease=lease,
                lease_token=lease_token,
            )

    work = FakeUnitOfWork(RegistrationUsers(), FakeSessions([]))
    outbox = DecryptionFailureOutbox()
    work.email_outbox = outbox

    def message_record(message_id, recipient):
        return {
            "message": EmailDeliveryMessage(
                id=message_id,
                user_id=USER_ID.value,
                recipient=recipient,
                subject="Verify",
                body="token",
            ),
            "last_attempt_at": None,
            "sent_at": None,
            "attempt_count": 0,
            "status": "pending",
            "available_at": NOW,
            "lease_token": None,
            "lease_expires_at": None,
            "failed_at": None,
        }

    outbox.records[first_id] = message_record(first_id, "corrupt@example.com")
    outbox.records[second_id] = message_record(second_id, "failed@example.com")
    outbox.records[third_id] = message_record(third_id, "healthy@example.com")

    class PartialProvider:
        def __init__(self) -> None:
            self.attempted: list[str] = []
            self.delivered: list[str] = []

        async def send(self, recipient: str, subject: str, body: str) -> None:
            self.attempted.append(recipient)
            if recipient == "failed@example.com":
                raise EmailDeliveryError()
            self.delivered.append(recipient)

    provider = PartialProvider()
    dispatcher = EmailOutboxDispatcher(work, provider, FakeClock())

    with capture_logs() as events:
        monkeypatch.setattr(
            email_delivery_module,
            "logger",
            structlog.get_logger("identity.email"),
        )
        with pytest.raises(EmailDeliveryError):
            asyncio.run(dispatcher.deliver_pending())

    assert provider.attempted == ["failed@example.com", "healthy@example.com"]
    assert provider.delivered == ["healthy@example.com"]
    assert outbox.records[second_id]["sent_at"] is None
    assert outbox.records[second_id]["last_attempt_at"] == NOW
    assert outbox.records[third_id]["sent_at"] == NOW
    assert outbox.records[third_id]["last_attempt_at"] == NOW
    assert any(
        event["event"] == "email_outbox_payload_decryption_failed"
        and event["outbox_id"] == str(first_id)
        for event in events
    )


def test_email_outbox_malformed_decrypted_payload_raises_specific_error() -> None:
    cipher = Fernet(Fernet.generate_key())
    repository = SqlAlchemyEmailOutboxRepository(SimpleNamespace())
    repository._fernet = cipher
    model = EmailOutboxModel(
        id=uuid4(),
        user_id=USER_ID.value,
        encrypted_payload=cipher.encrypt(
            b'{"recipient":42,"subject":"Verify","body":"token"}'
        ).decode("ascii"),
    )

    with pytest.raises(EmailOutboxPayloadDecryptionError):
        repository._decrypt(model)


def test_failed_email_delivery_preserves_outbox_for_retry() -> None:
    class FlakyProvider(CapturingEmailProvider):
        fail = True

        async def send(self, recipient: str, subject: str, body: str) -> None:
            if self.fail:
                raise EmailDeliveryError("provider response must remain private")
            await super().send(recipient, subject, body)

    users = RegistrationUsers()
    emails = FlakyProvider()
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
        email_provider=emails,
    )

    with pytest.raises(EmailDeliveryError):
        asyncio.run(
            service.register(
                "retry@example.com",
                "long passphrase",
                "retry_player",
                None,
            )
        )

    assert users.user is not None
    assert not users.user.is_verified
    assert len(work.email_verification_tokens.records) == 1
    outbox_id, outbox_record = next(iter(work.email_outbox.records.items()))
    original_message = outbox_record["message"]
    original_token = re.search(r"/verify-email\?token=([^\s&]+)", original_message.body)
    assert original_token is not None
    assert outbox_record["sent_at"] is None

    outbox_record["last_attempt_at"] = None
    outbox_record["available_at"] = NOW
    emails.fail = False
    delivered = asyncio.run(service._email_dispatcher.deliver(outbox_id))

    assert delivered is True
    assert emails.emails == [
        (
            original_message.recipient,
            original_message.subject,
            original_message.body,
        )
    ]
    assert outbox_record["sent_at"] is not None


def test_email_outbox_persists_bounded_exponential_retries() -> None:
    message_id = uuid4()
    work = FakeUnitOfWork(RegistrationUsers(), FakeSessions([]))
    message = EmailDeliveryMessage(
        message_id,
        USER_ID.value,
        "retry@example.test",
        "Verify",
        "encrypted token payload",
    )
    asyncio.run(work.email_outbox.add(message))
    current_time = [NOW]

    class AlwaysFailingProvider:
        async def send(self, recipient: str, subject: str, body: str) -> None:
            raise EmailDeliveryError()

    clock = SimpleNamespace(now=lambda: current_time[0])
    dispatcher = EmailOutboxDispatcher(work, AlwaysFailingProvider(), clock)
    observed_delays = []

    for expected_attempt in range(1, 6):
        with pytest.raises(EmailDeliveryError):
            asyncio.run(dispatcher.deliver(message_id))
        record = work.email_outbox.records[message_id]
        assert record["attempt_count"] == expected_attempt
        if expected_attempt < 5:
            next_attempt_at = record["available_at"]
            observed_delays.append(next_attempt_at - current_time[0])
            current_time[0] = next_attempt_at

    record = work.email_outbox.records[message_id]
    assert record["status"] == "failed"
    assert record["failed_at"] == current_time[0]
    assert observed_delays == [
        timedelta(seconds=30),
        timedelta(minutes=1),
        timedelta(minutes=2),
        timedelta(minutes=4),
    ]


def test_permanent_email_failure_is_not_retried() -> None:
    message_id = uuid4()
    work = FakeUnitOfWork(RegistrationUsers(), FakeSessions([]))
    asyncio.run(
        work.email_outbox.add(
            EmailDeliveryMessage(
                message_id,
                USER_ID.value,
                "permanent@example.test",
                "Verify",
                "encrypted token payload",
            )
        )
    )

    class RejectedProvider:
        async def send(self, recipient: str, subject: str, body: str) -> None:
            raise PermanentEmailDeliveryError(error_code="provider_http_400")

    dispatcher = EmailOutboxDispatcher(work, RejectedProvider(), FakeClock())
    with pytest.raises(PermanentEmailDeliveryError):
        asyncio.run(dispatcher.deliver(message_id))

    record = work.email_outbox.records[message_id]
    assert record["status"] == "failed"
    assert record["attempt_count"] == 1
    assert record["last_error_code"] == "provider_http_400"


def test_unexpected_provider_exception_is_persisted_for_retry() -> None:
    message_id = uuid4()
    work = FakeUnitOfWork(RegistrationUsers(), FakeSessions([]))
    asyncio.run(
        work.email_outbox.add(
            EmailDeliveryMessage(
                message_id,
                USER_ID.value,
                "unexpected@example.test",
                "Verify",
                "encrypted token payload",
            )
        )
    )

    class UnexpectedProvider:
        async def send(self, recipient: str, subject: str, body: str) -> None:
            raise RuntimeError("provider response included secret data")

    dispatcher = EmailOutboxDispatcher(work, UnexpectedProvider(), FakeClock())
    with pytest.raises(EmailDeliveryError) as error:
        asyncio.run(dispatcher.deliver(message_id))

    assert error.value.error_code == "unexpected_provider_error"
    record = work.email_outbox.records[message_id]
    assert record["status"] == "pending"
    assert record["attempt_count"] == 1
    assert record["last_error_code"] == "unexpected_provider_error"


def test_registration_token_verifies_account_and_cannot_be_reused() -> None:
    users = RegistrationUsers()
    emails = CapturingEmailProvider()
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
        clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
        email_provider=emails,
    )

    user, _profile = asyncio.run(
        service.register(
            "player@example.com",
            "long passphrase",
            "player_one",
            None,
        )
    )
    assert not user.is_verified
    with pytest.raises(UnverifiedUserError):
        asyncio.run(service.login("player@example.com", "long passphrase", "127.0.0.1"))

    body = emails.emails[0][2]
    assert "http://localhost:3000/verify-email?token=" in body
    assert "Verify my email" in body
    assert "POST " not in body
    assert "JSON body" not in body
    token_match = re.search(r"/verify-email\?token=([^\s&]+)", body)
    assert token_match is not None
    token = token_match.group(1)
    asyncio.run(service.verify_email(token))
    assert user.is_verified
    asyncio.run(service.login("player@example.com", "long passphrase", "127.0.0.1"))

    with pytest.raises(InvalidEmailVerificationTokenError):
        asyncio.run(service.verify_email(token))


def test_expired_email_verification_token_is_rejected() -> None:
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
        clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
        email_provider=CapturingEmailProvider(),
    )
    user, _profile = asyncio.run(
        service.register(
            "player@example.com",
            "long passphrase",
            "player_one",
            None,
        )
    )
    expired_raw_token = "expired-verification-token"
    token = EmailVerificationToken(
        hashlib.sha256(expired_raw_token.encode("utf-8")).hexdigest(),
        user.id,
        datetime.now(UTC) - timedelta(seconds=1),
    )
    work.email_verification_tokens.records[token.token_hash] = token

    with pytest.raises(InvalidEmailVerificationTokenError):
        asyncio.run(service.verify_email(expired_raw_token))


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
        email_provider=CapturingEmailProvider(),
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

    @staticmethod
    def _key(identity) -> str:
        prefix = "" if isinstance(identity, Email) else "username:"
        return f"{prefix}{identity.value}"

    async def is_limited(self, identity, client_ip: str) -> bool:
        return self._key(identity) in self.limited

    async def record_failure(self, identity, client_ip: str) -> None:
        key = self._key(identity)
        self.failures[key] = self.failures.get(key, 0) + 1
        if self.failures[key] >= 5:
            self.limited.add(key)

    async def clear(self, identity, client_ip: str) -> None:
        key = self._key(identity)
        self.failures.pop(key, None)
        self.limited.discard(key)


def test_login_records_failures_and_eventually_throttles_account() -> None:
    service, _work = _service([])
    throttle = FakeLoginThrottle()
    service._account_login_throttle = throttle

    identifiers = ("player@example.com", "player_one") * 3
    for identifier in identifiers[:5]:
        with pytest.raises(InvalidCredentialsError):
            asyncio.run(
                service.login(identifier, "wrong password", client_ip="127.0.0.1")
            )

    with pytest.raises(LoginRateLimitExceededError):
        asyncio.run(
            service.login("player_one", "wrong password", client_ip="127.0.0.1")
        )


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


def test_login_accepts_normalized_email_and_username_and_creates_sessions() -> None:
    service, work = _service([])
    work.users.user.change_password_hash(PasswordHash("hashed:secret"))

    email_result = asyncio.run(
        service.login(" Player@Example.COM ", "secret", client_ip="127.0.0.1")
    )
    username_result = asyncio.run(
        service.login(" PLAYER_ONE ", "secret", client_ip="127.0.0.1")
    )

    assert email_result.access_token
    assert email_result.refresh_token
    assert username_result.access_token
    assert username_result.refresh_token
    assert work.users.email_lookups == [Email("player@example.com")]
    assert work.users.username_lookups == []
    assert work.users.locked_username_lookups == [Username("player_one")]
    assert len(work.sessions.by_id) == 2


def test_username_login_rehash_uses_the_locked_user_lookup() -> None:
    service, work = _service([])
    work.users.user.change_password_hash(PasswordHash("legacy-hash"))

    class RehashingHasher:
        def verify(self, _password: str, _password_hash: PasswordHash) -> bool:
            return True

        def needs_rehash(self, _password_hash: PasswordHash) -> bool:
            return True

        def hash(self, password: str) -> PasswordHash:
            return PasswordHash(f"rehash:{password}")

    service._password_hasher = RehashingHasher()

    asyncio.run(service.login("player_one", "secret", client_ip="127.0.0.1"))

    assert work.users.locked_username_lookups == [Username("player_one")]
    assert work.users.username_lookups == []
    assert work.users.user.password_hash == PasswordHash("rehash:secret")


def test_login_uses_generic_credentials_error_for_wrong_password_or_missing_user() -> (
    None
):
    service, work = _service([])

    for identifier in ("player@example.com", "player_one"):
        with pytest.raises(InvalidCredentialsError):
            asyncio.run(service.login(identifier, "wrong password", "127.0.0.1"))

    work.users.user = None
    for identifier in ("missing@example.com", "missing_user"):
        with pytest.raises(InvalidCredentialsError):
            asyncio.run(service.login(identifier, "secret", "127.0.0.1"))


def test_login_rejects_inactive_accounts_for_both_identifier_types() -> None:
    service, work = _service([])
    work.users.user.change_password_hash(PasswordHash("hashed:secret"))
    work.users.user.deactivate(at=work.users.user.updated_at)

    for identifier in ("player@example.com", "player_one"):
        with pytest.raises(InactiveUserError):
            asyncio.run(service.login(identifier, "secret", "127.0.0.1"))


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
        email_provider=CapturingEmailProvider(),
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
    application = BACKEND_ROOT / "src" / "modules" / "identity" / "application"
    forbidden = ("sqlalchemy", "src.infrastructure", "src.core.config")
    python_files = list(application.glob("*.py"))
    assert python_files

    for path in python_files:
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

    now = datetime.now(UTC)
    valid_claims = {
        "sub": str(USER_ID.value),
        "sid": str(uuid4()),
        "iss": "cubiland",
        "aud": "cubiland-api",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=15)).timestamp()),
        "jti": str(uuid4()),
    }
    valid = jwt.encode(
        valid_claims,
        "test-secret-that-is-at-least-thirty-two-bytes",
        algorithm="HS256",
    )
    assert token_service.decode_access_token(valid)["sid"] == valid_claims["sid"]

    malformed = jwt.encode(
        {**valid_claims, "sid": 42},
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
    assert query._execution_options["populate_existing"] is True


def test_username_login_lookup_locks_only_the_identity_account_row() -> None:
    from src.modules.identity.infrastructure.repositories import (
        SqlAlchemyUserRepository,
    )

    database_session = SimpleNamespace(scalar=AsyncMock(return_value=None))
    repository = SqlAlchemyUserRepository(database_session)

    asyncio.run(repository.get_by_username_for_update(Username("player_one")))

    query = database_session.scalar.await_args.args[0]
    sql = str(query.compile(dialect=postgresql.dialect()))
    assert "FOR UPDATE OF identity_users" in sql


class _DbError:
    def __init__(self, constraint_name: str) -> None:
        self.driver_exception = SimpleNamespace(
            constraint_name=constraint_name,
            detail="Key already exists.",
            pgcode="23505",
            sqlstate="23505",
        )
        self.detail = self.driver_exception.detail
        self.pgcode = self.driver_exception.pgcode
        self.sqlstate = self.driver_exception.sqlstate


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

    async def flush(self) -> None:
        return None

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
        email_provider=CapturingEmailProvider(),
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
        ("uq_user_profile_profiles_username", UsernameAlreadyExistsError),
    ],
)
def test_asyncpg_constraint_errors_map_to_duplicate_conflicts(
    constraint: str,
    expected_error: type[Exception],
) -> None:
    database_session = _BrokenSession(constraint)
    unit_of_work = SqlAlchemyIdentityUnitOfWork(
        database_session,
        SimpleNamespace(),
    )

    async def run_transaction() -> None:
        async with unit_of_work.transaction():
            pass

    with pytest.raises(expected_error):
        asyncio.run(run_transaction())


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

    verification_indexes = {
        index.name: index for index in EmailVerificationTokenModel.__table__.indexes
    }
    active_token_index = verification_indexes[
        "uq_identity_email_verification_tokens_one_unused_per_user"
    ]
    assert active_token_index.unique is True
    assert str(active_token_index.dialect_options["postgresql"]["where"]) == (
        "consumed_at IS NULL"
    )
