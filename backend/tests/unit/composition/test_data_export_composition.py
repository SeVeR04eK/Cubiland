"""The download has to stay complete when a module gets a new table."""

from uuid import uuid4

from sqlalchemy import Table

import src.infrastructure.database.model_registry  # noqa: F401
from src.composition.data_export import LEFT_OUT, SECTIONS
from src.infrastructure.database.base import Base

# Tables that hold secrets, of which the download names only harmless columns.
SECRET = ("hash", "token", "payload", "password")


def _tables_of_a_user() -> set[str]:
    return {
        table.name
        for table in Base.metadata.tables.values()
        if any(
            key.column.table.name == "identity_users"
            for column in table.columns
            for key in column.foreign_keys
        )
    }


def _exported_tables() -> set[str]:
    return {
        table.name
        for query in SECTIONS.values()
        for column in query(uuid4()).selected_columns
        for table in [column.table]
        if isinstance(table, Table)
    }


def test_every_table_of_a_user_is_exported_or_left_out_for_a_reason() -> None:
    assert _tables_of_a_user() - _exported_tables() == set(LEFT_OUT)


def test_no_secret_is_exported() -> None:
    names = {
        column.name
        for query in SECTIONS.values()
        for column in query(uuid4()).selected_columns
    }

    assert {name for name in names if any(secret in name for secret in SECRET)} == {
        "password_changed_at"
    }
