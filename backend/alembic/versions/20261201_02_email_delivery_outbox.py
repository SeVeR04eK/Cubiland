"""Add an encrypted transactional email delivery outbox.

Revision ID: 20261201_02
Revises: 20261201_01
Create Date: 2026-12-01
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261201_02"
down_revision: str | None = "20261201_01"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "identity_email_outbox",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("encrypted_payload", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("attempt_count", sa.Integer(), nullable=False),
        sa.Column("last_attempt_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_identity_email_outbox_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_identity_email_outbox")),
    )
    op.create_index(
        op.f("ix_identity_email_outbox_user_id"),
        "identity_email_outbox",
        ["user_id"],
    )
    op.create_index(
        op.f("ix_identity_email_outbox_sent_at"),
        "identity_email_outbox",
        ["sent_at"],
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_identity_email_outbox_sent_at"),
        table_name="identity_email_outbox",
    )
    op.drop_index(
        op.f("ix_identity_email_outbox_user_id"),
        table_name="identity_email_outbox",
    )
    op.drop_table("identity_email_outbox")
