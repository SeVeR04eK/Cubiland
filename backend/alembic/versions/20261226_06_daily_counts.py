"""Add the daily counts of visits.

Revision ID: 20261226_06
Revises: 20261226_05
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261226_06"
down_revision: str | None = "20261226_05"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "analytics_daily_counts",
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("count", sa.Integer(), nullable=False),
        sa.CheckConstraint(
            "count > 0", name=op.f("ck_analytics_daily_counts_count_positive")
        ),
        sa.PrimaryKeyConstraint(
            "day", "kind", "name", name=op.f("pk_analytics_daily_counts")
        ),
    )


def downgrade() -> None:
    op.drop_table("analytics_daily_counts")
