"""Add the attempts at algorithms.

Revision ID: 20261225_04
Revises: 20261225_03
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261225_04"
down_revision: str | None = "20261225_03"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "algorithms_attempts",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("case_id", sa.String(length=10), nullable=False),
        sa.Column("duration_ms", sa.BigInteger(), nullable=False),
        sa.Column("performed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "duration_ms >= 0",
            name=op.f("ck_algorithms_attempts_duration_ms_not_negative"),
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_algorithms_attempts_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_algorithms_attempts")),
    )
    op.create_index(
        "ix_algorithms_attempts_user_id_case_id_performed_at",
        "algorithms_attempts",
        ["user_id", "case_id", "performed_at"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_algorithms_attempts_user_id_case_id_performed_at",
        table_name="algorithms_attempts",
    )
    op.drop_table("algorithms_attempts")
