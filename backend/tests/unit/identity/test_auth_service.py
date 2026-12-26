import asyncio
from datetime import timedelta
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi import Response

from src.modules.identity.application.auth_service import (
    AuthenticationResult,
    AuthService,
)
from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    InactiveUserError,
    InvalidCredentialsError,
    InvalidRefreshSessionError,
    LoginRateLimitExceededError,
)
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.presentation.dependencies import AuthenticatedUser
from src.modules.identity.presentation.router import logout_all
from src.shared.domain import UserId
from tests.unit.identity.fakes import (
    FAMILY_ID,
    NOW,
    USER_ID,
    FakeAccessTokens,
    FakeClock,
    FakePasswordHasher,
    FakeProfiles,
    FakeRefreshTokens,
    FakeSessions,
    FakeUnitOfWork,
    FakeUsers,
    refresh_session,
)


def _service(sessions: list[RefreshSession]):
    user = User.create(
        Email("player@example.com"),
        PasswordHash("hash"),
        user_id=USER_ID,
        created_at=NOW,
    )
    user.verify_email(at=NOW)
    work = FakeUnitOfWork(
        FakeUsers(user),
        FakeSessions(sessions),
        FakeProfiles({"player_one": USER_ID}),
    )
    service = AuthService(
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


def test_refresh_reuse_commits_family_revocation_before_rejecting() -> None:
    stale = refresh_session("old", revoked_at=NOW - timedelta(minutes=1))
    active = refresh_session("current")
    service, work = _service([stale, active])

    with pytest.raises(InvalidRefreshSessionError):
        asyncio.run(service.refresh("old"))

    assert work.commits == 1
    assert all(record.revoked_at is not None for record in work.sessions.by_id.values())


def test_concurrent_refresh_only_rotates_once_then_revokes_reused_family() -> None:
    service, work = _service([refresh_session("old")])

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
    expired = refresh_session("expired", expires_at=NOW - timedelta(seconds=1))
    service, work = _service([expired])

    with pytest.raises(InvalidRefreshSessionError):
        asyncio.run(service.refresh("expired"))

    assert work.commits == 1
    assert work.sessions.by_id[expired.id].revoked_at == NOW


def test_refresh_rechecks_expiry_after_waiting_for_user_lock() -> None:
    session = refresh_session(
        "expires-while-waiting", expires_at=NOW + timedelta(seconds=1)
    )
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
    active = refresh_session("logout-token")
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
    active_session = refresh_session("new-token")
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


def test_logout_all_revokes_only_authenticated_users_sessions() -> None:
    own = refresh_session("own")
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


def test_logout_all_revokes_the_sessions_of_the_caller_and_clears_cookies() -> None:
    revoked: list[UserId] = []

    class AuthService:
        async def logout_all(self, user_id: UserId) -> int:
            revoked.append(user_id)
            return 0

    response = Response()
    result = asyncio.run(
        logout_all(
            response,
            AuthenticatedUser(USER_ID, (Role.USER,), uuid4()),
            AuthService(),
            None,
        )
    )

    assert revoked == [USER_ID]
    assert result.status_code == 204
    cookie_headers = result.headers.getlist("set-cookie")
    assert len(cookie_headers) == 2
    assert any("cubiland_refresh" in value for value in cookie_headers)
    assert any("cubiland_csrf" in value for value in cookie_headers)


class FakeLoginThrottle:
    def __init__(self) -> None:
        self.failures: dict[str, int] = {}
        self.limited = set()

    @staticmethod
    def _key(identity) -> str:
        return identity.value if isinstance(identity, Email) else f"username:{identity}"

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
    # The username is resolved by the profiles port, then the account row is
    # locked by id; there is no unlocked account read.
    assert work.profiles.username_lookups == ["player_one"]
    assert work.users.locked_id_lookups == [USER_ID]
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
    changed_at = work.users.user.password_changed_at

    asyncio.run(service.login("player_one", "secret", client_ip="127.0.0.1"))

    assert work.profiles.username_lookups == ["player_one"]
    assert work.users.locked_id_lookups == [USER_ID]
    assert work.users.user.password_hash == PasswordHash("rehash:secret")
    # It is still the same password.
    assert work.users.user.password_changed_at == changed_at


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
