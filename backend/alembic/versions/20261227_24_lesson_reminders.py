"""Store who wants to be reminded of the next lesson.

Revision ID: 20261227_24
Revises: 20261226_23
Create Date: 2026-12-27
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261227_24"
down_revision: str | None = "20261226_23"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "reminders_lesson_reminders",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("weekdays", postgresql.ARRAY(sa.SmallInteger()), nullable=False),
        sa.Column("time", sa.Time(), nullable=False),
        sa.Column("time_zone", sa.String(length=64), nullable=False),
        sa.Column("next_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("unanswered_count", sa.SmallInteger(), nullable=False),
        sa.CheckConstraint(
            "cardinality(weekdays) BETWEEN 1 AND 7",
            name=op.f("ck_reminders_lesson_reminders_weekdays"),
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_reminders_lesson_reminders_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reminders_lesson_reminders")),
        sa.UniqueConstraint(
            "user_id", name=op.f("uq_reminders_lesson_reminders_user_id")
        ),
    )
    op.create_index(
        op.f("ix_reminders_lesson_reminders_next_at"),
        "reminders_lesson_reminders",
        ["next_at"],
    )


def downgrade() -> None:
    op.drop_table("reminders_lesson_reminders")
