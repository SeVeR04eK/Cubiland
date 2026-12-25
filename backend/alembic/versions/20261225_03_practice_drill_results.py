"""Add the results of practice drills.

Revision ID: 20261225_03
Revises: 20261225_01
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261225_03"
down_revision: str | None = "20261225_01"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "practice_drill_results",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("drill", sa.String(length=20), nullable=False),
        sa.Column("case_id", sa.String(length=10), nullable=True),
        sa.Column("attempt_count", sa.Integer(), nullable=False),
        sa.Column("success_count", sa.Integer(), nullable=True),
        sa.Column("average_ms", sa.BigInteger(), nullable=True),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "attempt_count > 0",
            name=op.f("ck_practice_drill_results_attempt_count_positive"),
        ),
        sa.CheckConstraint(
            "success_count BETWEEN 0 AND attempt_count",
            name=op.f("ck_practice_drill_results_success_count_valid"),
        ),
        sa.CheckConstraint(
            "average_ms >= 0",
            name=op.f("ck_practice_drill_results_average_ms_not_negative"),
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_practice_drill_results_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_practice_drill_results")),
    )
    op.create_index(
        "ix_practice_drill_results_user_id_drill_finished_at",
        "practice_drill_results",
        ["user_id", "drill", "finished_at"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_practice_drill_results_user_id_drill_finished_at",
        table_name="practice_drill_results",
    )
    op.drop_table("practice_drill_results")
