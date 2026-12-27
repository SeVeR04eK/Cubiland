import asyncio
import hashlib
import re
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.composition.identity import build_identity_unit_of_work
from src.modules.identity.application.auth_service import AuthService
from src.modules.identity.application.email_delivery import EmailOutboxDispatcher
from src.modules.identity.application.exceptions import EmailDeliveryError
from src.modules.identity.application.registration_service import RegistrationService
from src.modules.identity.domain.exceptions import (
    InvalidCredentialsError,
    InvalidEmailVerificationTokenError,
    UnverifiedUserError,
)
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.config import (
    IdentityRuntimeConfig,
    build_access_token_service,
)
from src.modules.identity.infrastructure.models import (
    RoleModel,
    UserModel,
    UserRoleModel,
)
from src.modules.identity.infrastructure.password_hasher import Argon2IdPasswordHasher
from src.modules.identity.infrastructure.refresh_token import SecureRefreshTokenService
from src.modules.user_profiles.infrastructure.models import UserProfileModel
from tests.integration.identity.support import (
    CapturingEmailProvider,
    create_unverified_user,
)


@pytest.mark.anyio
async def test_registration_verification_login_and_protected_access(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailOutboxModel,
        EmailVerificationTokenModel,
    )
    from src.modules.identity.presentation.dependencies import get_current_user

    email_provider = CapturingEmailProvider()
    hasher = Argon2IdPasswordHasher()
    token_service = build_access_token_service()
    config = IdentityRuntimeConfig(
        access_token_lifetime=timedelta(minutes=15),
        refresh_token_lifetime=timedelta(days=30),
    )
    user_id = None

    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(RoleModel(name=Role.USER.value))

    async with isolated_session_factory() as session:
        service = AuthService(
            unit_of_work=build_identity_unit_of_work(session),
            password_hasher=hasher,
            token_service=token_service,
            refresh_token_service=SecureRefreshTokenService(),
            config=config,
            clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
        )
        registration = RegistrationService(
            unit_of_work=build_identity_unit_of_work(session),
            password_hasher=hasher,
            clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
            email_provider=email_provider,
        )
        user, _profile = await registration.register(
            "verification-flow@example.test",
            "a sufficiently long passphrase",
            "verification_player",
            None,
        )
        user_id = user.id.value
        assert not user.is_verified
        with pytest.raises(UnverifiedUserError):
            await service.login(
                "verification-flow@example.test",
                "a sufficiently long passphrase",
                client_ip="127.0.0.1",
            )
        with pytest.raises(UnverifiedUserError):
            await service.login(
                "VERIFICATION_PLAYER",
                "a sufficiently long passphrase",
                client_ip="127.0.0.1",
            )
        with pytest.raises(InvalidEmailVerificationTokenError):
            await registration.verify_email("not-a-valid-token")

        assert len(email_provider.emails) == 1
        assert (
            "http://localhost:3000/verify-email?token=" in (email_provider.emails[0][2])
        )
        assert "POST " not in email_provider.emails[0][2]
        raw_token = re.search(
            r"/verify-email\?token=([^\s&]+)",
            email_provider.emails[0][2],
        )
        assert raw_token is not None
        outbox_message = await session.scalar(
            select(EmailOutboxModel).where(
                EmailOutboxModel.user_id == user_id,
            )
        )
        assert outbox_message is not None
        assert outbox_message.user_id == user.id.value
        assert outbox_message.sent_at is not None
        assert raw_token.group(1) not in outbox_message.encrypted_payload
        profile_record = await session.scalar(
            select(UserProfileModel).where(UserProfileModel.user_id == user_id)
        )
        role_record = await session.scalar(
            select(UserRoleModel).where(UserRoleModel.user_id == user_id)
        )
        verification_token_record = await session.scalar(
            select(EmailVerificationTokenModel).where(
                EmailVerificationTokenModel.user_id == user_id,
            )
        )
        assert profile_record is not None
        assert role_record is not None
        assert verification_token_record is not None
        await session.commit()
        await registration.verify_email(raw_token.group(1))

        with pytest.raises(InvalidEmailVerificationTokenError):
            await registration.verify_email(raw_token.group(1))

        verified = await service.login(
            "verification-flow@example.test",
            "a sufficiently long passphrase",
            client_ip="127.0.0.1",
        )
        assert verified.access_token
        assert verified.refresh_token
        verified_by_username = await service.login(
            " VERIFICATION_PLAYER ",
            "a sufficiently long passphrase",
            client_ip="127.0.0.1",
        )
        assert verified_by_username.access_token
        assert verified_by_username.refresh_token

        with pytest.raises(InvalidCredentialsError):
            await service.login(
                "verification_player",
                "incorrect password",
                client_ip="127.0.0.1",
            )
        with pytest.raises(InvalidCredentialsError):
            await service.login(
                "missing_player",
                "a sufficiently long passphrase",
                client_ip="127.0.0.1",
            )

        authenticated = await get_current_user(
            HTTPAuthorizationCredentials(
                scheme="Bearer",
                credentials=verified.access_token,
            ),
            session,
        )
        assert authenticated.id.value == user_id
        # The units of work of the request begin their own transactions.
        assert not session.in_transaction()

        with pytest.raises(HTTPException) as unknown_session:
            await get_current_user(
                HTTPAuthorizationCredentials(
                    scheme="Bearer",
                    credentials=token_service.create_access_token(
                        user.id, str(uuid4())
                    ),
                ),
                session,
            )
        assert unknown_session.value.status_code == 401
        await session.rollback()

        expired_raw_token = "expired-verification-token"
        session.add(
            EmailVerificationTokenModel(
                token_hash=hashlib.sha256(
                    expired_raw_token.encode("utf-8")
                ).hexdigest(),
                user_id=user_id,
                expires_at=datetime.now(UTC) - timedelta(seconds=1),
            )
        )
        await session.commit()
        with pytest.raises(InvalidEmailVerificationTokenError):
            await registration.verify_email(expired_raw_token)


@pytest.mark.anyio
async def test_registration_username_race_rolls_back_the_losing_account(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.application.exceptions import (
        UsernameUnavailableError,
    )

    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(RoleModel(name=Role.USER.value))

    def create_service(session: AsyncSession) -> RegistrationService:
        return RegistrationService(
            unit_of_work=build_identity_unit_of_work(session),
            password_hasher=Argon2IdPasswordHasher(),
            clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
            email_provider=CapturingEmailProvider(),
        )

    async with isolated_session_factory() as session:
        winner, _ = await create_service(session).register(
            "race-winner@example.test",
            "a sufficiently long passphrase",
            "contested_name",
            None,
        )

    async with isolated_session_factory() as session:
        service = create_service(session)

        # Simulate the loser of a concurrent race: its fast-path check ran
        # before the winner committed, so only the unique constraint can stop
        # it, inside the profiles adapter's write.
        async def username_looked_free(_username: str) -> bool:
            return False

        service._unit_of_work.profiles.is_username_taken = username_looked_free

        with pytest.raises(UsernameUnavailableError):
            await service.register(
                "race-loser@example.test",
                "a sufficiently long passphrase",
                " Contested_Name ",
                None,
            )

    async with isolated_session_factory() as verification_session:
        assert (
            await verification_session.scalar(
                select(UserModel).where(UserModel.email == "race-loser@example.test")
            )
            is None
        )
        profiles = (
            await verification_session.scalars(
                select(UserProfileModel).where(
                    UserProfileModel.username == "contested_name"
                )
            )
        ).all()
        assert [profile.user_id for profile in profiles] == [winner.id.value]


@pytest.mark.anyio
async def test_registration_rolls_back_after_user_flush_failure(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailOutboxModel,
        EmailVerificationTokenModel,
    )

    email = "rollback-after-flush@example.test"
    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(RoleModel(name=Role.USER.value))

    async with isolated_session_factory() as session:
        unit_of_work = build_identity_unit_of_work(session)
        real_outbox_add = unit_of_work.email_outbox.add
        inserted_user_id = None

        async def fail_outbox_add(_message) -> None:
            nonlocal inserted_user_id
            persisted_user = await session.scalar(
                select(UserModel).where(UserModel.email == email)
            )
            assert persisted_user is not None
            inserted_user_id = persisted_user.id
            await real_outbox_add(_message)
            await session.flush()
            raise RuntimeError("Simulated failure before transaction commit.")

        unit_of_work.email_outbox.add = fail_outbox_add
        service = RegistrationService(
            unit_of_work=unit_of_work,
            password_hasher=Argon2IdPasswordHasher(),
            clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
            email_provider=CapturingEmailProvider(),
        )

        with pytest.raises(RuntimeError, match="Simulated failure"):
            await service.register(
                email,
                "a sufficiently long passphrase",
                "rollback_player",
                None,
            )

        assert inserted_user_id is not None
        async with isolated_session_factory() as verification_session:
            assert (
                await verification_session.scalar(
                    select(UserModel).where(UserModel.email == email)
                )
                is None
            )
            assert (
                await verification_session.scalar(
                    select(UserProfileModel).where(
                        UserProfileModel.user_id == inserted_user_id,
                    )
                )
                is None
            )
            assert (
                await verification_session.scalar(
                    select(UserRoleModel).where(
                        UserRoleModel.user_id == inserted_user_id,
                    )
                )
                is None
            )
            assert (
                await verification_session.scalar(
                    select(EmailVerificationTokenModel).where(
                        EmailVerificationTokenModel.user_id == inserted_user_id,
                    )
                )
                is None
            )
            assert (
                await verification_session.scalar(
                    select(EmailOutboxModel).where(
                        EmailOutboxModel.user_id == inserted_user_id,
                    )
                )
                is None
            )


@pytest.mark.anyio
async def test_failed_email_delivery_is_recoverable_and_verification_is_single_use(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailOutboxModel,
        EmailVerificationTokenModel,
    )

    class FlakyProvider:
        def __init__(self) -> None:
            self.fail = True
            self.attempts: list[tuple[str, str, str]] = []
            self.delivered: list[tuple[str, str, str]] = []

        async def send(
            self,
            recipient: str,
            subject: str,
            body: str,
            unsubscribe_url: str | None = None,
        ) -> None:
            self.attempts.append((recipient, subject, body))
            if self.fail:
                raise EmailDeliveryError("private provider response")
            self.delivered.append((recipient, subject, body))

    class MutableClock:
        def __init__(self) -> None:
            self.value = datetime.now(UTC)

        def now(self) -> datetime:
            return max(self.value, datetime.now(UTC))

    provider = FlakyProvider()
    clock = MutableClock()
    hasher = Argon2IdPasswordHasher()

    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(RoleModel(name=Role.USER.value))

    async with isolated_session_factory() as session:
        service = RegistrationService(
            unit_of_work=build_identity_unit_of_work(session),
            password_hasher=hasher,
            clock=clock,
            email_provider=provider,
        )
        with pytest.raises(EmailDeliveryError):
            await service.register(
                "retry-flow@example.test",
                "a sufficiently long passphrase",
                "retry_flow_player",
                None,
            )

        assert len(provider.attempts) == 1
        token_match = re.search(
            r"/verify-email\?token=([^\s&]+)",
            provider.attempts[0][2],
        )
        assert token_match is not None
        raw_token = token_match.group(1)
        outbox = await session.scalar(
            select(EmailOutboxModel).where(
                EmailOutboxModel.user_id
                == await session.scalar(
                    select(UserModel.id).where(
                        UserModel.email == "retry-flow@example.test",
                    )
                )
            )
        )
        assert outbox is not None
        assert outbox.sent_at is None
        assert raw_token not in outbox.encrypted_payload
        persisted_token = await session.scalar(
            select(EmailVerificationTokenModel).where(
                EmailVerificationTokenModel.user_id == outbox.user_id,
            )
        )
        assert persisted_token is not None
        assert (
            persisted_token.token_hash
            == hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        )

        clock.value = outbox.available_at + timedelta(seconds=1)
        await session.commit()
        provider.fail = False
        dispatcher = EmailOutboxDispatcher(
            build_identity_unit_of_work(session),
            provider,
            clock,
        )
        assert await dispatcher.deliver_pending() == 1
        assert provider.delivered[0] == provider.attempts[0]

    async def verify_with_separate_session():
        async with isolated_session_factory() as session:
            service = RegistrationService(
                unit_of_work=build_identity_unit_of_work(session),
                password_hasher=hasher,
                clock=clock,
                email_provider=provider,
            )
            await service.verify_email(raw_token)

    results = await asyncio.gather(
        verify_with_separate_session(),
        verify_with_separate_session(),
        return_exceptions=True,
    )
    assert sum(result is None for result in results) == 1
    assert (
        sum(
            isinstance(result, InvalidEmailVerificationTokenError) for result in results
        )
        == 1
    )


def _verification_service(
    session: AsyncSession,
    provider: CapturingEmailProvider,
) -> RegistrationService:
    return RegistrationService(
        unit_of_work=build_identity_unit_of_work(session),
        password_hasher=Argon2IdPasswordHasher(),
        clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
        email_provider=provider,
    )


def _raw_verification_token(body: str) -> str:
    match = re.search(r"/verify-email\?token=([^\s&]+)", body)
    assert match is not None
    return match.group(1)


@pytest.mark.anyio
async def test_resend_invalidates_previous_token_and_preserves_non_enumerating_behavior(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailOutboxModel,
        EmailVerificationTokenModel,
    )

    email = "resend-lifecycle@example.test"
    user_id = await create_unverified_user(isolated_session_factory, email)
    provider = CapturingEmailProvider()

    async with isolated_session_factory() as session:
        first_message_id = await _verification_service(
            session,
            provider,
        ).resend_verification(email)
    assert first_message_id is not None
    first_token = _raw_verification_token(provider.emails[-1][2])

    async with isolated_session_factory() as session:
        second_message_id = await _verification_service(
            session,
            provider,
        ).resend_verification(email)
    assert second_message_id is not None
    async with isolated_session_factory() as session:
        service = _verification_service(session, provider)
        with pytest.raises(InvalidEmailVerificationTokenError):
            await service.verify_email(first_token)
        second_token = _raw_verification_token(provider.emails[-1][2])
        await service.verify_email(second_token)
        assert await service.resend_verification(email) is None
        assert await service.resend_verification("missing@example.test") is None

    async with isolated_session_factory() as session:
        tokens = list(
            (
                await session.scalars(
                    select(EmailVerificationTokenModel).where(
                        EmailVerificationTokenModel.user_id == user_id
                    )
                )
            ).all()
        )
        outbox_records = list(
            (
                await session.scalars(
                    select(EmailOutboxModel).where(EmailOutboxModel.user_id == user_id)
                )
            ).all()
        )
        user = await session.get(UserModel, user_id)

    assert len(tokens) == 2
    assert all(token.consumed_at is not None for token in tokens)
    assert len(outbox_records) == 2
    assert all(record.status == "sent" for record in outbox_records)
    for recipient, _subject, body in provider.emails:
        assert recipient == email
        raw_token = _raw_verification_token(body)
        assert all(
            raw_token not in record.encrypted_payload for record in outbox_records
        )
        assert hashlib.sha256(raw_token.encode("utf-8")).hexdigest() in {
            token.token_hash for token in tokens
        }
    assert user is not None and user.is_verified


@pytest.mark.anyio
async def test_concurrent_resends_leave_only_the_last_token_usable(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailVerificationTokenModel,
    )

    email = "parallel-resend@example.test"
    user_id = await create_unverified_user(isolated_session_factory, email)
    provider = CapturingEmailProvider()

    async def resend() -> UUID | None:
        async with isolated_session_factory() as session:
            return await _verification_service(
                session,
                provider,
            ).resend_verification(email)

    message_ids = await asyncio.gather(resend(), resend(), resend())
    assert all(message_id is not None for message_id in message_ids)

    async with isolated_session_factory() as session:
        tokens = list(
            (
                await session.scalars(
                    select(EmailVerificationTokenModel).where(
                        EmailVerificationTokenModel.user_id == user_id
                    )
                )
            ).all()
        )
    active_tokens = [token for token in tokens if token.consumed_at is None]
    assert len(tokens) == 3
    assert len(active_tokens) == 1

    raw_tokens = [_raw_verification_token(message[2]) for message in provider.emails]
    active_hashes = {token.token_hash for token in active_tokens}
    assert (
        sum(
            hashlib.sha256(raw_token.encode("utf-8")).hexdigest() in active_hashes
            for raw_token in raw_tokens
        )
        == 1
    )


@pytest.mark.anyio
async def test_concurrent_verification_and_resend_are_serialized(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailVerificationTokenModel,
    )

    email = "verify-resend-race@example.test"
    user_id = await create_unverified_user(isolated_session_factory, email)
    raw_token = "concurrent-verification-token"
    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(
                EmailVerificationTokenModel(
                    token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
                    user_id=user_id,
                    expires_at=datetime.now(UTC) + timedelta(hours=24),
                )
            )

    provider = CapturingEmailProvider()

    async def verify() -> None:
        async with isolated_session_factory() as session:
            await _verification_service(session, provider).verify_email(raw_token)

    async def resend() -> UUID | None:
        async with isolated_session_factory() as session:
            return await _verification_service(
                session,
                provider,
            ).resend_verification(email)

    verify_result, resend_result = await asyncio.gather(
        verify(),
        resend(),
        return_exceptions=True,
    )
    assert verify_result is None or isinstance(
        verify_result, InvalidEmailVerificationTokenError
    )

    async with isolated_session_factory() as session:
        user = await session.get(UserModel, user_id)
        tokens = list(
            (
                await session.scalars(
                    select(EmailVerificationTokenModel).where(
                        EmailVerificationTokenModel.user_id == user_id
                    )
                )
            ).all()
        )
    assert user is not None
    active_tokens = [token for token in tokens if token.consumed_at is None]
    if verify_result is None:
        assert resend_result is None
        assert user.is_verified
        assert not active_tokens
    else:
        assert isinstance(resend_result, UUID)
        assert not user.is_verified
        assert len(active_tokens) == 1


@pytest.mark.anyio
async def test_outbox_failure_rolls_back_resend_token_invalidation_and_creation(
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )
    from src.modules.identity.infrastructure.models import (
        EmailOutboxModel,
        EmailVerificationTokenModel,
    )

    email = "resend-rollback@example.test"
    user_id = await create_unverified_user(isolated_session_factory, email)
    provider = CapturingEmailProvider()

    async with isolated_session_factory() as session:
        message_id = await _verification_service(
            session,
            provider,
        ).resend_verification(email)
    assert message_id is not None

    async def fail_outbox_add(_repository, _message) -> None:
        raise RuntimeError("outbox insert failed")

    monkeypatch.setattr(SqlAlchemyEmailOutboxRepository, "add", fail_outbox_add)
    with pytest.raises(RuntimeError, match="outbox insert failed"):
        async with isolated_session_factory() as session:
            await _verification_service(
                session,
                provider,
            ).resend_verification(email)

    async with isolated_session_factory() as session:
        tokens = list(
            (
                await session.scalars(
                    select(EmailVerificationTokenModel).where(
                        EmailVerificationTokenModel.user_id == user_id
                    )
                )
            ).all()
        )
        outbox_records = list(
            (
                await session.scalars(
                    select(EmailOutboxModel).where(EmailOutboxModel.user_id == user_id)
                )
            ).all()
        )
    assert len(tokens) == 1
    assert tokens[0].consumed_at is None
    assert len(outbox_records) == 1


@pytest.mark.anyio
async def test_valid_verification_token_for_verified_account_is_consumed(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailVerificationTokenModel,
    )

    email = "already-verified@example.test"
    user_id = uuid4()
    raw_token = "valid-token-for-verified-account"
    now = datetime.now(UTC)
    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(
                UserModel(
                    id=user_id,
                    email=email,
                    password_hash="$argon2id$test",
                    is_active=True,
                    is_verified=True,
                    created_at=now,
                    updated_at=now,
                )
            )
            await session.flush()
            session.add(
                EmailVerificationTokenModel(
                    token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
                    user_id=user_id,
                    expires_at=now + timedelta(hours=24),
                )
            )

    async with isolated_session_factory() as session:
        await _verification_service(
            session,
            CapturingEmailProvider(),
        ).verify_email(raw_token)

    async with isolated_session_factory() as session:
        user = await session.get(UserModel, user_id)
        token = await session.get(
            EmailVerificationTokenModel,
            hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
        )
    assert user is not None and user.is_verified
    assert token is not None and token.consumed_at is not None


@pytest.mark.anyio
async def test_verification_failure_rolls_back_account_and_token_updates(
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailVerificationTokenModel,
    )
    from src.modules.identity.infrastructure.repositories import (
        SqlAlchemyEmailVerificationTokenRepository,
    )

    email = "verification-rollback@example.test"
    user_id = await create_unverified_user(isolated_session_factory, email)
    raw_token = "verification-rollback-token"
    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(
                EmailVerificationTokenModel(
                    token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
                    user_id=user_id,
                    expires_at=datetime.now(UTC) + timedelta(hours=24),
                )
            )

    async def fail_token_update(_repository, _token) -> None:
        raise RuntimeError("token update failed")

    monkeypatch.setattr(
        SqlAlchemyEmailVerificationTokenRepository,
        "update",
        fail_token_update,
    )
    with pytest.raises(RuntimeError, match="token update failed"):
        async with isolated_session_factory() as session:
            await _verification_service(
                session,
                CapturingEmailProvider(),
            ).verify_email(raw_token)

    async with isolated_session_factory() as session:
        user = await session.get(UserModel, user_id)
        token = await session.get(
            EmailVerificationTokenModel,
            hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
        )
    assert user is not None and not user.is_verified
    assert token is not None and token.consumed_at is None


@pytest.mark.anyio
async def test_outbox_claim_is_exclusive_and_expired_lease_can_be_reclaimed(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.application.email_outbox import EmailDeliveryMessage
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )
    from src.modules.identity.infrastructure.models import EmailOutboxModel

    user_id = await create_unverified_user(
        isolated_session_factory,
        "email-outbox-lease@example.test",
    )
    message_id = uuid4()
    first_lease_token = uuid4()
    second_lease_token = uuid4()
    lease = timedelta(minutes=1)
    message = EmailDeliveryMessage(
        message_id,
        user_id,
        "email-outbox-lease@example.test",
        "Verify",
        "encrypted token payload",
    )

    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyEmailOutboxRepository(session).add(message)

    async with isolated_session_factory() as session:
        inserted = await session.get(EmailOutboxModel, message_id)
        assert inserted is not None
        now = max(datetime.now(UTC), inserted.available_at)

    async with isolated_session_factory() as first_session:
        async with first_session.begin():
            claimed = await SqlAlchemyEmailOutboxRepository(first_session).claim(
                message_id,
                at=now + timedelta(seconds=1),
                lease=lease,
                lease_token=first_lease_token,
            )
            assert claimed is not None
            assert claimed.attempt_count == 1

            async with isolated_session_factory() as competing_session:
                async with competing_session.begin():
                    duplicate_claim = await SqlAlchemyEmailOutboxRepository(
                        competing_session
                    ).claim(
                        message_id,
                        at=now + timedelta(seconds=1),
                        lease=lease,
                        lease_token=uuid4(),
                    )
            assert duplicate_claim is None

    expired_at = now + lease + timedelta(seconds=2)
    async with isolated_session_factory() as session:
        async with session.begin():
            repository = SqlAlchemyEmailOutboxRepository(session)
            assert (
                await repository.mark_sent(
                    message_id,
                    at=expired_at,
                    lease_token=first_lease_token,
                )
                is False
            )
            assert (
                await repository.record_failure(
                    message_id,
                    at=expired_at,
                    lease_token=first_lease_token,
                    next_attempt_at=expired_at + timedelta(minutes=1),
                    error_code="stale_worker",
                )
                is False
            )
            reclaimed = await repository.claim(
                message_id,
                at=expired_at,
                lease=lease,
                lease_token=second_lease_token,
            )
            assert reclaimed is not None
            assert reclaimed.attempt_count == 2
            assert await repository.mark_sent(
                message_id,
                at=expired_at + timedelta(seconds=1),
                lease_token=second_lease_token,
            )

    async with isolated_session_factory() as session:
        record = await session.get(EmailOutboxModel, message_id)
    assert record is not None
    assert record.status == "sent"
    assert record.attempt_count == 2
