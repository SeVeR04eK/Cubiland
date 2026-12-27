"""Store the messages of the chat, and reports about them.

Revision ID: 20261226_21
Revises: 20261226_20
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261226_21"
down_revision: str | None = "20261226_20"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "community_messages",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("room", sa.String(length=20), nullable=False),
        sa.Column("author_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["author_id"],
            ["identity_users.id"],
            name=op.f("fk_community_messages_author_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_community_messages")),
    )
    op.create_index(
        op.f("ix_community_messages_author_id"), "community_messages", ["author_id"]
    )
    op.create_index(
        "ix_community_messages_room_created_at_id",
        "community_messages",
        ["room", "created_at", "id"],
    )
    op.create_index(
        "ix_community_messages_created_at", "community_messages", ["created_at"]
    )

    op.add_column(
        "community_reports",
        sa.Column("message_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.add_column(
        "community_reports", sa.Column("message_text", sa.Text(), nullable=True)
    )
    op.create_check_constraint(
        op.f("ck_community_reports_message_complete"),
        "community_reports",
        "(message_id IS NULL) = (message_text IS NULL)",
    )
    op.create_index(
        op.f("ix_community_reports_message_id"), "community_reports", ["message_id"]
    )
    op.drop_constraint("uq_community_reports_reporter_reported", "community_reports")
    op.create_unique_constraint(
        "uq_community_reports_reporter_reported_message",
        "community_reports",
        ["reporter_id", "reported_id", "message_id"],
        postgresql_nulls_not_distinct=True,
    )


def downgrade() -> None:
    # What is about a message has no place in the table as it was.
    op.execute("DELETE FROM community_reports WHERE message_id IS NOT NULL")
    op.drop_constraint(
        "uq_community_reports_reporter_reported_message", "community_reports"
    )
    op.create_unique_constraint(
        "uq_community_reports_reporter_reported",
        "community_reports",
        ["reporter_id", "reported_id"],
    )
    op.drop_index(op.f("ix_community_reports_message_id"), "community_reports")
    op.drop_constraint(
        op.f("ck_community_reports_message_complete"), "community_reports"
    )
    op.drop_column("community_reports", "message_text")
    op.drop_column("community_reports", "message_id")
    op.drop_table("community_messages")
