"""Store the weekly competitions and what users have solved in them.

Revision ID: 20261226_18
Revises: 20261226_17
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261226_18"
down_revision: str | None = "20261226_17"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "community_competitions",
        sa.Column("week", sa.Date(), nullable=False),
        sa.Column("cubes", postgresql.JSONB(), nullable=False),
        sa.PrimaryKeyConstraint("week", name=op.f("pk_community_competitions")),
    )
    op.create_table(
        "community_competition_entries",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("week", sa.Date(), nullable=False),
        sa.Column("durations_ms", postgresql.ARRAY(sa.BigInteger()), nullable=False),
        sa.Column("penalties", postgresql.ARRAY(sa.String(length=20)), nullable=False),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("average_ms", sa.BigInteger(), nullable=True),
        sa.Column("best_ms", sa.BigInteger(), nullable=True),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_community_competition_entries_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "user_id", "week", name=op.f("pk_community_competition_entries")
        ),
    )
    op.create_index(
        "ix_community_competition_entries_week_average_best",
        "community_competition_entries",
        ["week", "average_ms", "best_ms"],
    )


def downgrade() -> None:
    op.drop_table("community_competition_entries")
    op.drop_table("community_competitions")
