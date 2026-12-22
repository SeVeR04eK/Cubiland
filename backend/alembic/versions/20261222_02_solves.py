"""Add solve sessions and solves.

Revision ID: 20261222_02
Revises: 20261222_01
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261222_02"
down_revision: str | None = "20261222_01"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "solving_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("name", sa.String(length=50), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_solving_sessions_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_solving_sessions")),
        sa.UniqueConstraint("user_id", "id", name="uq_solving_sessions_user_id_id"),
    )
    op.create_table(
        "solving_solves",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("session_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("duration_ms", sa.BigInteger(), nullable=False),
        sa.Column("penalty", sa.String(length=20), nullable=False),
        sa.Column("scramble", sa.Text(), nullable=True),
        sa.Column("solving_method", sa.String(length=50), nullable=True),
        sa.Column("solved_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "duration_ms >= 0",
            name=op.f("ck_solving_solves_duration_ms_not_negative"),
        ),
        sa.CheckConstraint(
            "penalty IN ('NONE', 'PLUS_TWO', 'DNF')",
            name=op.f("ck_solving_solves_penalty_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["user_id", "session_id"],
            ["solving_sessions.user_id", "solving_sessions.id"],
            name="fk_solving_solves_user_id_solving_sessions",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_solving_solves")),
    )
    op.create_index(
        "ix_solving_solves_user_id_solved_at",
        "solving_solves",
        ["user_id", "solved_at"],
    )
    op.create_index(
        "ix_solving_solves_session_id_solved_at",
        "solving_solves",
        ["session_id", "solved_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_solving_solves_session_id_solved_at", table_name="solving_solves")
    op.drop_index("ix_solving_solves_user_id_solved_at", table_name="solving_solves")
    op.drop_table("solving_solves")
    op.drop_table("solving_sessions")
