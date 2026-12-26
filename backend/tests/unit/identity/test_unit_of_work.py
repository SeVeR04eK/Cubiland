import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import IntegrityError

from src.modules.identity.domain.exceptions import EmailAlreadyExistsError
from src.modules.identity.infrastructure.models import (
    EmailVerificationTokenModel,
    RefreshSessionModel,
    UserModel,
)
from src.modules.identity.infrastructure.repositories import (
    SqlAlchemyRefreshSessionRepository,
)
from src.modules.identity.infrastructure.unit_of_work import (
    SqlAlchemyIdentityUnitOfWork,
)
from tests.unit.identity.fakes import USER_ID, FakeProfiles


def test_refresh_lookup_uses_a_database_row_lock() -> None:
    database_session = SimpleNamespace(scalar=AsyncMock(return_value=None))
    repository = SqlAlchemyRefreshSessionRepository(database_session)

    asyncio.run(repository.get_by_token_hash_for_update("token-hash"))

    query = database_session.scalar.await_args.args[0]
    assert "FOR UPDATE" in str(query.compile(dialect=postgresql.dialect()))
    assert query._execution_options["populate_existing"] is True


def test_username_login_locks_the_account_row_by_id() -> None:
    from src.modules.identity.infrastructure.repositories import (
        SqlAlchemyUserRepository,
    )

    database_session = SimpleNamespace(scalar=AsyncMock(return_value=None))
    repository = SqlAlchemyUserRepository(database_session)

    asyncio.run(repository.get_by_id_for_update(USER_ID))

    query = database_session.scalar.await_args.args[0]
    sql = str(query.compile(dialect=postgresql.dialect()))
    assert "FOR UPDATE" in sql
    assert "user_profile" not in sql
    assert query._execution_options["populate_existing"] is True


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


def test_asyncpg_email_constraint_error_maps_to_duplicate_conflict() -> None:
    database_session = _BrokenSession("uq_identity_users_email")
    unit_of_work = SqlAlchemyIdentityUnitOfWork(database_session, FakeProfiles())

    async def run_transaction() -> None:
        async with unit_of_work.transaction():
            pass

    with pytest.raises(EmailAlreadyExistsError):
        asyncio.run(run_transaction())

    assert database_session.transaction.rolled_back is True


def test_identity_unit_of_work_leaves_foreign_constraints_unmapped() -> None:
    # Profile constraints are translated by the profiles adapter at the write;
    # the identity unit of work must not interpret another module's names.
    database_session = _BrokenSession("uq_user_profile_profiles_username")
    unit_of_work = SqlAlchemyIdentityUnitOfWork(database_session, FakeProfiles())

    async def run_transaction() -> None:
        async with unit_of_work.transaction():
            pass

    with pytest.raises(IntegrityError):
        asyncio.run(run_transaction())

    assert database_session.transaction.rolled_back is True


def test_identity_tables_keep_uniqueness_at_database_boundary() -> None:
    user_uniques = {
        constraint.name
        for constraint in UserModel.__table__.constraints
        if constraint.__class__.__name__ == "UniqueConstraint"
    }
    refresh_uniques = {
        constraint.name
        for constraint in RefreshSessionModel.__table__.constraints
        if constraint.__class__.__name__ == "UniqueConstraint"
    }

    assert "uq_identity_users_email" in user_uniques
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
