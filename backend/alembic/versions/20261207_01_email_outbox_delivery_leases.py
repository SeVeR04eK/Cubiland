"""Persist email outbox delivery states, leases, and retry scheduling.

Revision ID: 20261207_01
Revises: 20261206_01
Create Date: 2026-12-07
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261207_01"
down_revision: str | None = "20261206_01"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "identity_email_outbox",
        sa.Column(
            "status",
            sa.String(length=16),
            nullable=True,
            server_default=sa.text("'pending'"),
        ),
    )
    op.add_column(
        "identity_email_outbox",
        sa.Column(
            "available_at",
            sa.DateTime(timezone=True),
            nullable=True,
            server_default=sa.func.now(),
        ),
    )
    op.add_column(
        "identity_email_outbox",
        sa.Column("lease_token", sa.Uuid(), nullable=True),
    )
    op.add_column(
        "identity_email_outbox",
        sa.Column("lease_expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "identity_email_outbox",
        sa.Column("failed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "identity_email_outbox",
        sa.Column("last_error_code", sa.String(length=64), nullable=True),
    )
    op.execute(
        "UPDATE identity_email_outbox "
        "SET status = CASE WHEN sent_at IS NOT NULL THEN 'sent' ELSE 'pending' END, "
        "available_at = CASE WHEN last_attempt_at IS NOT NULL "
        "THEN last_attempt_at + INTERVAL '1 minute' ELSE created_at END"
    )
    op.alter_column("identity_email_outbox", "status", nullable=False)
    op.alter_column("identity_email_outbox", "available_at", nullable=False)
    op.create_check_constraint(
        "ck_identity_email_outbox_status",
        "identity_email_outbox",
        "status IN ('pending', 'processing', 'sent', 'failed')",
    )
    op.create_index(
        "ix_identity_email_outbox_delivery_state",
        "identity_email_outbox",
        ["status", "available_at", "lease_expires_at"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_identity_email_outbox_delivery_state",
        table_name="identity_email_outbox",
    )
    op.drop_constraint(
        "ck_identity_email_outbox_status",
        "identity_email_outbox",
        type_="check",
    )
    op.drop_column("identity_email_outbox", "last_error_code")
    op.drop_column("identity_email_outbox", "failed_at")
    op.drop_column("identity_email_outbox", "lease_expires_at")
    op.drop_column("identity_email_outbox", "lease_token")
    op.drop_column("identity_email_outbox", "available_at")
    op.drop_column("identity_email_outbox", "status")
