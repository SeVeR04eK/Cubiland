"""Stand-ins for the database, the hashing and the email provider of Identity."""

import asyncio
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock
from uuid import uuid4

from src.modules.identity.application.account_profiles import AccountProfile
from src.modules.identity.application.email_outbox import EmailDeliveryMessage
from src.modules.identity.application.exceptions import InvalidAccountProfileError
from src.modules.identity.domain.entities.email_verification_token import (
    EmailVerificationToken,
)
from src.modules.identity.domain.entities.google_account import GoogleAccount
from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.domain.value_objects.role import Role
from src.shared.domain import UserId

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
        self.locked_id_lookups: list[UserId] = []
        self.roles = {Role.USER}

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

    async def add(self, _user: User) -> None:
        return None

    async def update(self, _user: User) -> None:
        return None

    async def delete(self, _user_id: UserId) -> None:
        return None

    async def get_roles(self, _user_id: UserId) -> tuple[Role, ...]:
        return tuple(self.roles)

    async def assign_role(self, _user_id: UserId, role: Role) -> None:
        self.roles.add(role)

    async def remove_role(self, _user_id: UserId, role: Role) -> None:
        self.roles.discard(role)


class FakeProfiles:
    """In-memory ``AccountProfiles``: Identity's view of the profiles module."""

    def __init__(self, user_ids: dict[str, UserId] | None = None) -> None:
        self.user_ids = dict(user_ids or {})
        self.added: list[AccountProfile] = []
        self.username_lookups: list[str] = []

    def normalize_username(self, username: str) -> str:
        normalized = username.strip().lower()
        if not normalized.replace("_", "").isalnum():
            raise InvalidAccountProfileError("Invalid username.")
        return normalized

    async def is_username_taken(self, username: str) -> bool:
        return username in self.user_ids

    async def find_user_id_by_username(self, username: str) -> UserId | None:
        self.username_lookups.append(username)
        return self.user_ids.get(username)

    async def create_profile(
        self,
        user_id: UserId,
        username: str,
        display_name: str | None,
    ) -> AccountProfile:
        profile = AccountProfile(username, display_name or username)
        self.user_ids[username] = user_id
        self.added.append(profile)
        return profile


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

    async def send(
        self,
        recipient: str,
        subject: str,
        body: str,
        unsubscribe_url: str | None = None,
    ) -> None:
        self.emails.append((recipient, subject, body))


class RegistrationUsers(FakeUsers):
    def __init__(self) -> None:
        self.added = []
        self.assigned = []
        self.email_lookups = []
        self.locked_id_lookups = []
        self.roles = {Role.USER}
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


class FakeGoogleAccounts:
    def __init__(self) -> None:
        self.accounts: list[GoogleAccount] = []

    async def get_by_subject(self, subject: str) -> GoogleAccount | None:
        return next((a for a in self.accounts if a.identity.subject == subject), None)

    async def get_by_user_id(self, user_id: UserId) -> GoogleAccount | None:
        return next((a for a in self.accounts if a.user_id == user_id), None)

    async def add(self, account: GoogleAccount) -> None:
        self.accounts.append(account)

    async def delete(self, user_id: UserId) -> None:
        self.accounts = [a for a in self.accounts if a.user_id != user_id]


class FakeUnitOfWork:
    def __init__(self, users, sessions, profiles=None) -> None:
        self.users = users
        self.sessions = sessions
        self.profiles = profiles or FakeProfiles()
        self.email_verification_tokens = FakeEmailVerificationTokens()
        self.password_reset_tokens = AsyncMock()
        self.email_changes = AsyncMock()
        self.google_accounts = FakeGoogleAccounts()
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


def refresh_session(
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
