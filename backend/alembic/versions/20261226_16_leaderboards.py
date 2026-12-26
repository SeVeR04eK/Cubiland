"""Store the best results for the leaderboards.

Revision ID: 20261226_16
Revises: 20261226_15
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261226_16"
down_revision: str | None = "20261226_15"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "community_standings",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("board", sa.String(length=20), nullable=False),
        sa.Column("value", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_community_standings_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "user_id", "board", name=op.f("pk_community_standings")
        ),
    )
    op.create_index(
        "ix_community_standings_board_value", "community_standings", ["board", "value"]
    )


def downgrade() -> None:
    op.drop_table("community_standings")
