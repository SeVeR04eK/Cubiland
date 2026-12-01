"""Add persistent single-use email verification tokens.

Revision ID: 20261201_01
Revises: 20261129_01
Create Date: 2026-12-01
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261201_01"
down_revision: str | None = "20261129_01"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "identity_email_verification_tokens",
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_identity_email_verification_tokens_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "token_hash",
            name=op.f("pk_identity_email_verification_tokens"),
        ),
    )
    op.create_index(
        op.f("ix_identity_email_verification_tokens_user_id"),
        "identity_email_verification_tokens",
        ["user_id"],
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_identity_email_verification_tokens_user_id"),
        table_name="identity_email_verification_tokens",
    )
    op.drop_table("identity_email_verification_tokens")
