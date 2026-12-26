"""Add the marks that users give to algorithms.

Revision ID: 20261226_07
Revises: 20261226_06
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261226_07"
down_revision: str | None = "20261226_06"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "algorithms_case_marks",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("case_id", sa.String(length=10), nullable=False),
        sa.Column("mark", sa.String(length=20), nullable=False),
        sa.Column("marked_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "mark IN ('LEARNING', 'LEARNED')",
            name=op.f("ck_algorithms_case_marks_mark_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_algorithms_case_marks_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "user_id", "case_id", name=op.f("pk_algorithms_case_marks")
        ),
    )


def downgrade() -> None:
    op.drop_table("algorithms_case_marks")
