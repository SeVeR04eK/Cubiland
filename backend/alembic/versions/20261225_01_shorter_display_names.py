"""Limit display names to 30 characters.

Revision ID: 20261225_01
Revises: 20261223_02
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261225_01"
down_revision: str | None = "20261223_02"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # A profile with a longer name could not be loaded any more. The cut must
    # not leave a space at the end, and a name of spaces alone would be empty,
    # so it becomes the username, as at registration.
    op.execute(
        """
        UPDATE user_profile_profiles
        SET display_name = COALESCE(
            NULLIF(rtrim(left(btrim(display_name), 30)), ''),
            username
        )
        WHERE char_length(display_name) > 30
        """
    )
    op.alter_column(
        "user_profile_profiles",
        "display_name",
        existing_type=sa.String(length=128),
        type_=sa.String(length=30),
        existing_nullable=False,
    )


def downgrade() -> None:
    # The shortened names stay short: the rest of them is not stored anywhere.
    op.alter_column(
        "user_profile_profiles",
        "display_name",
        existing_type=sa.String(length=30),
        type_=sa.String(length=128),
        existing_nullable=False,
    )
