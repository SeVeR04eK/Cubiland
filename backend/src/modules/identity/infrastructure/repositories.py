from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import ColumnElement, delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute

from src.modules.identity.domain.entities.email_change import EmailChange
from src.modules.identity.domain.entities.email_verification_token import (
    EmailVerificationToken,
)
from src.modules.identity.domain.entities.google_account import GoogleAccount
from src.modules.identity.domain.entities.password_reset_token import (
    PasswordResetToken,
)
from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.value_objects.device import Device
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.google_identity import GoogleIdentity
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.models import (
    EmailChangeModel,
    EmailVerificationTokenModel,
    GoogleAccountModel,
    PasswordResetTokenModel,
    RefreshSessionModel,
    RoleModel,
    UserModel,
    UserRoleModel,
)
from src.shared.domain import UserId

# Conventions in this module:
# - ``*_for_update`` methods use SELECT ... FOR UPDATE with populate_existing=True.
#   The session may already hold the row from an earlier unlocked read, and
#   without populate_existing the identity map would return that stale copy
#   instead of the state read under the lock.
# - Where several rows are locked, they are locked in a fixed order (ORDER BY a
#   key) so concurrent transactions cannot deadlock on each other.
# - State-changing writes that must happen at most once are conditional UPDATEs
#   whose rowcount says whether this transaction won the race.


class SqlAlchemyEmailVerificationTokenRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_token_hash_for_update(
        self,
        token_hash: str,
    ) -> EmailVerificationToken | None:
        model = await self._session.scalar(
            select(EmailVerificationTokenModel)
            .where(EmailVerificationTokenModel.token_hash == token_hash)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        return _verification_token_from_model(model) if model is not None else None

    async def get_user_id_by_token_hash(self, token_hash: str) -> UserId | None:
        user_id = await self._session.scalar(
            select(EmailVerificationTokenModel.user_id).where(
                EmailVerificationTokenModel.token_hash == token_hash
            )
        )
        return UserId(user_id) if user_id is not None else None

    async def invalidate_unused_for_user(
        self,
        user_id: UserId,
        *,
        at: datetime,
    ) -> None:
        models = await self._session.scalars(
            select(EmailVerificationTokenModel)
            .where(
                EmailVerificationTokenModel.user_id == user_id.value,
                EmailVerificationTokenModel.consumed_at.is_(None),
            )
            .order_by(EmailVerificationTokenModel.token_hash)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        for model in models:
            token = _verification_token_from_model(model)
            token.invalidate(at=at)
            model.consumed_at = token.consumed_at

    async def add(self, token: EmailVerificationToken) -> None:
        self._session.add(
            EmailVerificationTokenModel(
                token_hash=token.token_hash,
                user_id=token.user_id.value,
                expires_at=token.expires_at,
                consumed_at=token.consumed_at,
            )
        )

    async def update(self, token: EmailVerificationToken) -> None:
        model = await self._session.get(
            EmailVerificationTokenModel,
            token.token_hash,
        )
        if model is not None:
            model.consumed_at = token.consumed_at

    async def delete_expired(self, *, at: datetime) -> int:
        return await _delete_expired(
            self._session, EmailVerificationTokenModel.expires_at, at
        )


class SqlAlchemyPasswordResetTokenRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_token_hash(self, token_hash: str) -> PasswordResetToken | None:
        model = await self._session.scalar(
            select(PasswordResetTokenModel)
            .where(PasswordResetTokenModel.token_hash == token_hash)
            .execution_options(populate_existing=True)
        )
        return _password_reset_token_from_model(model) if model is not None else None

    async def add(self, token: PasswordResetToken) -> None:
        self._session.add(
            PasswordResetTokenModel(
                token_hash=token.token_hash,
                user_id=token.user_id.value,
                created_at=token.created_at,
                expires_at=token.expires_at,
                consumed_at=token.consumed_at,
            )
        )

    async def invalidate_active_for_user(
        self,
        user_id: UserId,
        *,
        at: datetime,
    ) -> None:
        # The lifetime bounds match the consumption_within_lifetime CHECK
        # constraint, so setting consumed_at=at never violates it. Expired tokens
        # are already unusable and are left alone.
        await self._session.execute(
            update(PasswordResetTokenModel)
            .where(
                PasswordResetTokenModel.user_id == user_id.value,
                PasswordResetTokenModel.consumed_at.is_(None),
                PasswordResetTokenModel.created_at <= at,
                PasswordResetTokenModel.expires_at > at,
            )
            .values(consumed_at=at)
            .execution_options(synchronize_session="fetch")
        )

    async def consume(self, token: PasswordResetToken, *, at: datetime) -> bool:
        consumed_at = token.validate_consumption(at=at)

        result = await self._session.execute(
            update(PasswordResetTokenModel)
            .where(
                PasswordResetTokenModel.token_hash == token.token_hash,
                PasswordResetTokenModel.user_id == token.user_id.value,
                PasswordResetTokenModel.consumed_at.is_(None),
                PasswordResetTokenModel.created_at <= consumed_at,
                PasswordResetTokenModel.expires_at > consumed_at,
            )
            .values(consumed_at=consumed_at)
            .execution_options(synchronize_session="fetch")
        )
        # 0 rows: another transaction consumed or invalidated the token first.
        if int(getattr(result, "rowcount", 0)) != 1:
            return False

        token.consume(at=consumed_at)
        return True

    async def delete_expired(self, *, at: datetime) -> int:
        return await _delete_expired(
            self._session, PasswordResetTokenModel.expires_at, at
        )


class SqlAlchemyEmailChangeRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_user_id(self, user_id: UserId) -> EmailChange | None:
        return await self._get(EmailChangeModel.user_id == user_id.value)

    async def get_by_token_hash(self, token_hash: str) -> EmailChange | None:
        return await self._get(EmailChangeModel.token_hash == token_hash)

    async def _get(self, condition: ColumnElement[bool]) -> EmailChange | None:
        model = await self._session.scalar(
            select(EmailChangeModel)
            .where(condition)
            .execution_options(populate_existing=True)
        )
        if model is None:
            return None
        return EmailChange(
            UserId(model.user_id),
            Email(model.new_email),
            model.token_hash,
            created_at=model.created_at,
            expires_at=model.expires_at,
        )

    async def save(self, change: EmailChange) -> None:
        values = {
            "new_email": change.new_email.value,
            "token_hash": change.token_hash,
            "created_at": change.created_at,
            "expires_at": change.expires_at,
        }
        await self._session.execute(
            insert(EmailChangeModel)
            .values(user_id=change.user_id.value, **values)
            .on_conflict_do_update(index_elements=["user_id"], set_=values)
        )

    async def delete(self, user_id: UserId) -> None:
        await self._session.execute(
            delete(EmailChangeModel).where(EmailChangeModel.user_id == user_id.value)
        )

    async def delete_expired(self, *, at: datetime) -> int:
        return await _delete_expired(self._session, EmailChangeModel.expires_at, at)


class SqlAlchemyGoogleAccountRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_subject(self, subject: str) -> GoogleAccount | None:
        return await self._get(GoogleAccountModel.subject == subject)

    async def get_by_user_id(self, user_id: UserId) -> GoogleAccount | None:
        return await self._get(GoogleAccountModel.user_id == user_id.value)

    async def _get(self, condition: ColumnElement[bool]) -> GoogleAccount | None:
        model = await self._session.scalar(select(GoogleAccountModel).where(condition))
        if model is None:
            return None
        return GoogleAccount(
            UserId(model.user_id),
            GoogleIdentity(model.subject, Email(model.email)),
            model.connected_at,
        )

    async def add(self, account: GoogleAccount) -> None:
        self._session.add(
            GoogleAccountModel(
                user_id=account.user_id.value,
                subject=account.identity.subject,
                email=account.identity.email.value,
                connected_at=account.connected_at,
            )
        )

    async def delete(self, user_id: UserId) -> None:
        await self._session.execute(
            delete(GoogleAccountModel).where(
                GoogleAccountModel.user_id == user_id.value
            )
        )


class SqlAlchemyUserRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_id(self, user_id: UserId) -> User | None:
        model = await self._session.get(UserModel, user_id.value)
        return _user_from_model(model) if model is not None else None

    async def get_by_id_for_update(self, user_id: UserId) -> User | None:
        model = await self._session.scalar(
            select(UserModel)
            .where(UserModel.id == user_id.value)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        return _user_from_model(model) if model is not None else None

    async def get_by_email(self, email: Email) -> User | None:
        model = await self._session.scalar(
            select(UserModel).where(UserModel.email == email.value)
        )
        return _user_from_model(model) if model is not None else None

    async def get_by_email_for_update(self, email: Email) -> User | None:
        model = await self._session.scalar(
            select(UserModel)
            .where(UserModel.email == email.value)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        return _user_from_model(model) if model is not None else None

    async def add(self, user: User) -> None:
        self._session.add(
            UserModel(
                id=user.id.value,
                email=user.email.value,
                password_hash=_hash_value(user),
                password_changed_at=user.password_changed_at,
                is_active=user.is_active,
                is_verified=user.is_verified,
                created_at=user.created_at,
                updated_at=user.updated_at,
            )
        )

    async def update(self, user: User) -> None:
        model = await self._session.get(UserModel, user.id.value)
        if model is None:
            return
        model.email = user.email.value
        model.password_hash = _hash_value(user)
        model.password_changed_at = user.password_changed_at
        model.is_active = user.is_active
        model.is_verified = user.is_verified
        model.created_at = user.created_at
        model.updated_at = user.updated_at

    async def delete(self, user_id: UserId) -> None:
        model = await self._session.get(UserModel, user_id.value)
        if model is not None:
            await self._session.delete(model)

    async def get_roles(self, user_id: UserId) -> tuple[Role, ...]:
        stmt = (
            select(RoleModel.name)
            .join(UserRoleModel, UserRoleModel.role_id == RoleModel.id)
            .where(UserRoleModel.user_id == user_id.value)
        )
        names = (await self._session.scalars(stmt)).all()
        return tuple(Role(name) for name in names)

    async def assign_role(self, user_id: UserId, role: Role) -> None:
        role_model = await self._session.scalar(
            select(RoleModel).where(RoleModel.name == role.value)
        )
        if role_model is None:
            raise RuntimeError(f"Required identity role {role.value} is not seeded.")

        exists = await self._session.scalar(
            select(UserRoleModel).where(
                UserRoleModel.user_id == user_id.value,
                UserRoleModel.role_id == role_model.id,
            )
        )
        if exists is None:
            self._session.add(
                UserRoleModel(user_id=user_id.value, role_id=role_model.id)
            )

    async def remove_role(self, user_id: UserId, role: Role) -> None:
        role_id = select(RoleModel.id).where(RoleModel.name == role.value)
        await self._session.execute(
            delete(UserRoleModel).where(
                UserRoleModel.user_id == user_id.value,
                UserRoleModel.role_id == role_id.scalar_subquery(),
            )
        )


class SqlAlchemyRefreshSessionRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_id(
        self,
        session_id: UUID,
    ) -> RefreshSession | None:
        model = await self._session.get(RefreshSessionModel, session_id)
        return _session_from_model(model) if model is not None else None

    async def get_by_token_hash(
        self,
        token_hash: str,
    ) -> RefreshSession | None:
        model = await self._session.scalar(
            select(RefreshSessionModel).where(
                RefreshSessionModel.token_hash == token_hash
            )
        )
        return _session_from_model(model) if model is not None else None

    async def get_by_token_hash_for_update(
        self,
        token_hash: str,
    ) -> RefreshSession | None:
        model = await self._session.scalar(
            select(RefreshSessionModel)
            .where(RefreshSessionModel.token_hash == token_hash)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        return _session_from_model(model) if model is not None else None

    async def list_open(self, user_id: UserId, *, at: datetime) -> list[RefreshSession]:
        # Rotation leaves one row of each sign-in that is not revoked.
        models = await self._session.scalars(
            select(RefreshSessionModel)
            .where(
                RefreshSessionModel.user_id == user_id.value,
                RefreshSessionModel.revoked_at.is_(None),
                RefreshSessionModel.expires_at > at,
            )
            .order_by(RefreshSessionModel.created_at.desc(), RefreshSessionModel.id)
        )
        return [_session_from_model(model) for model in models]

    async def add(self, session: RefreshSession) -> None:
        self._session.add(
            RefreshSessionModel(
                id=session.id,
                user_id=session.user_id.value,
                token_hash=session.token_hash,
                token_family_id=session.token_family_id,
                created_at=session.created_at,
                expires_at=session.expires_at,
                last_used_at=session.last_used_at,
                revoked_at=session.revoked_at,
                replaced_by_session_id=session.replaced_by_session_id,
                browser=session.device.browser,
                system=session.device.system,
            )
        )
        # Flush now: revoke() runs a direct UPDATE that sets the predecessor's
        # replaced_by_session_id FK to this row, and that bypasses the ORM's
        # insert ordering.
        await self._session.flush()

    async def revoke(
        self,
        session_id: UUID,
        *,
        replaced_by_session_id: UUID | None = None,
    ) -> bool:
        now = datetime.now(UTC)
        values: dict[str, object] = {
            "revoked_at": now,
            "replaced_by_session_id": replaced_by_session_id,
        }
        if replaced_by_session_id is not None:
            # Rotation is the only use of a refresh token, so record it as such.
            values["last_used_at"] = now
        result = await self._session.execute(
            update(RefreshSessionModel)
            .where(
                RefreshSessionModel.id == session_id,
                RefreshSessionModel.revoked_at.is_(None),
            )
            .values(**values)
        )
        # False: the session was already revoked, e.g. by a concurrent rotation.
        return bool(getattr(result, "rowcount", 0))

    async def revoke_active_descendant(self, session_id: UUID) -> bool:
        """Follow the rotation chain from ``session_id`` and revoke its live end."""
        ancestor = await self._session.get(RefreshSessionModel, session_id)
        if ancestor is None:
            return False
        family_id = ancestor.token_family_id
        successor_id = ancestor.replaced_by_session_id
        while successor_id is not None:
            successor = await self._session.scalar(
                select(RefreshSessionModel)
                .where(
                    RefreshSessionModel.id == successor_id,
                    RefreshSessionModel.token_family_id == family_id,
                )
                .with_for_update()
            )
            if successor is None:
                return False
            if successor.revoked_at is None:
                return await self.revoke(successor.id)
            successor_id = successor.replaced_by_session_id
        return False

    async def revoke_family(self, token_family_id: UUID) -> None:
        # Lock the whole family in id order first, so concurrent revocations
        # and rotations in this family cannot deadlock.
        await self._session.execute(
            select(RefreshSessionModel.id)
            .where(RefreshSessionModel.token_family_id == token_family_id)
            .order_by(RefreshSessionModel.id)
            .with_for_update()
        )
        # Each UPDATE gets a fresh READ COMMITTED snapshot. The second pass
        # catches a session that a concurrent rotation committed after the
        # first pass's snapshot was taken.
        for _ in range(2):
            await self._session.execute(
                update(RefreshSessionModel)
                .where(
                    RefreshSessionModel.token_family_id == token_family_id,
                    RefreshSessionModel.revoked_at.is_(None),
                )
                .values(revoked_at=datetime.now(UTC))
            )

    async def revoke_user_sessions(self, user_id: UserId) -> int:
        # Same lock-then-double-sweep approach as revoke_family.
        revoked_count = 0
        await self._session.execute(
            select(RefreshSessionModel.id)
            .where(RefreshSessionModel.user_id == user_id.value)
            .order_by(RefreshSessionModel.id)
            .with_for_update()
        )
        for _ in range(2):
            result = await self._session.execute(
                update(RefreshSessionModel)
                .where(
                    RefreshSessionModel.user_id == user_id.value,
                    RefreshSessionModel.revoked_at.is_(None),
                )
                .values(revoked_at=datetime.now(UTC))
            )
            revoked_count += int(getattr(result, "rowcount", 0))
        return revoked_count

    async def delete_expired(self, *, at: datetime) -> int:
        return await _delete_expired(self._session, RefreshSessionModel.expires_at, at)


async def _delete_expired(
    session: AsyncSession, expires_at: InstrumentedAttribute[datetime], at: datetime
) -> int:
    result = await session.execute(delete(expires_at.class_).where(expires_at <= at))
    return int(getattr(result, "rowcount", 0))


def _hash_value(user: User) -> str | None:
    return user.password_hash.value if user.password_hash is not None else None


def _user_from_model(model: UserModel) -> User:
    return User(
        UserId(model.id),
        Email(model.email),
        PasswordHash(model.password_hash) if model.password_hash is not None else None,
        is_active=model.is_active,
        is_verified=model.is_verified,
        created_at=model.created_at,
        updated_at=model.updated_at,
        password_changed_at=model.password_changed_at,
    )


def _verification_token_from_model(
    model: EmailVerificationTokenModel,
) -> EmailVerificationToken:
    return EmailVerificationToken(
        model.token_hash,
        UserId(model.user_id),
        model.expires_at,
        consumed_at=model.consumed_at,
    )


def _password_reset_token_from_model(
    model: PasswordResetTokenModel,
) -> PasswordResetToken:
    return PasswordResetToken(
        model.token_hash,
        UserId(model.user_id),
        model.created_at,
        model.expires_at,
        consumed_at=model.consumed_at,
    )


def _session_from_model(model: RefreshSessionModel) -> RefreshSession:
    return RefreshSession(
        model.id,
        UserId(model.user_id),
        model.token_hash,
        model.token_family_id,
        model.expires_at,
        created_at=model.created_at,
        last_used_at=model.last_used_at,
        revoked_at=model.revoked_at,
        replaced_by_session_id=model.replaced_by_session_id,
        device=Device(browser=model.browser, system=model.system),
    )
