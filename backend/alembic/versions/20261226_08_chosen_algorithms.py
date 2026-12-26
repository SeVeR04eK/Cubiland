"""Add the algorithms that users choose for the cases.

Revision ID: 20261226_08
Revises: 20261226_07
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261226_08"
down_revision: str | None = "20261226_07"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "algorithms_chosen_algorithms",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("case_id", sa.String(length=10), nullable=False),
        sa.Column("moves", sa.String(length=120), nullable=False),
        sa.Column("chosen_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_algorithms_chosen_algorithms_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "user_id", "case_id", name=op.f("pk_algorithms_chosen_algorithms")
        ),
    )


def downgrade() -> None:
    op.drop_table("algorithms_chosen_algorithms")
