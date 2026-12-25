from datetime import UTC, datetime
from uuid import uuid4

import pytest
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory
from sqlalchemy import Connection, String, inspect, select
from sqlalchemy.ext.asyncio import AsyncEngine

from src.modules.identity.infrastructure.models import UserModel
from src.modules.user_profiles.domain import MAX_DISPLAY_NAME_LENGTH
from src.modules.user_profiles.infrastructure.models import UserProfileModel

pytestmark = pytest.mark.anyio

_NAMES = {
    "short": ("Player One", "Player One"),
    "at_the_limit": ("x" * 30, "x" * 30),
    "too_long": ("x" * 31, "x" * 30),
    "longest": ("y" * 128, "y" * 30),
    # The 30th character is a space.
    "cut_after_word": (
        "Twenty-nine characters of it. And more",
        "Twenty-nine characters of it.",
    ),
    # Characters are counted, not bytes.
    "not_ascii": ("ñ" * 31, "ñ" * 30),
    "space_in_front": (" " * 30 + "Player", "Player"),
    "only_spaces": (" " * 31, "only_spaces"),
}


def _length_of_the_column(connection: Connection) -> int | None:
    columns = inspect(connection).get_columns(UserProfileModel.__tablename__)
    column = next(item for item in columns if item["name"] == "display_name")
    assert isinstance(column["type"], String)
    return column["type"].length


def _shorten_names(connection: Connection) -> dict[str, str]:
    """Return the names by username after the downgrade and the upgrade."""
    script = ScriptDirectory.from_config(Config("alembic.ini"))
    migration = script.get_revision("20261225_01").module
    now = datetime.now(UTC)

    with Operations.context(MigrationContext.configure(connection)):
        migration.downgrade()
        assert _length_of_the_column(connection) == 128

        for username, (name, _) in _NAMES.items():
            user_id = uuid4()
            connection.execute(
                UserModel.__table__.insert().values(
                    id=user_id,
                    email=f"{username}@example.test",
                    password_hash="not-a-real-hash",
                    is_active=True,
                    is_verified=True,
                    created_at=now,
                    updated_at=now,
                )
            )
            connection.execute(
                UserProfileModel.__table__.insert().values(
                    id=uuid4(),
                    user_id=user_id,
                    username=username,
                    display_name=name,
                    created_at=now,
                    updated_at=now,
                )
            )

        migration.upgrade()

    assert _length_of_the_column(connection) == MAX_DISPLAY_NAME_LENGTH
    rows = connection.execute(
        select(UserProfileModel.username, UserProfileModel.display_name)
    )
    return {row.username: row.display_name for row in rows}


async def test_migration_shortens_long_display_names(
    isolated_engine: AsyncEngine,
) -> None:
    async with isolated_engine.begin() as connection:
        names = await connection.run_sync(_shorten_names)

    assert names == {username: expected for username, (_, expected) in _NAMES.items()}
