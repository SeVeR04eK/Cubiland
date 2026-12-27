"""Let users sign in with a Google account, and without a password.

Revision ID: 20261227_26
Revises: 20261227_25
Create Date: 2026-12-27
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261227_26"
down_revision: str | None = "20261227_25"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "identity_google_accounts",
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("subject", sa.String(255), nullable=False),
        sa.Column("email", sa.String(254), nullable=False),
        sa.Column("connected_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_identity_google_accounts_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("user_id", name=op.f("pk_identity_google_accounts")),
        sa.UniqueConstraint("subject", name="uq_identity_google_accounts_subject"),
    )
    op.alter_column("identity_users", "password_hash", nullable=True)


def downgrade() -> None:
    # No password has this hash. Its users can set one with an email.
    op.execute(
        "UPDATE identity_users SET password_hash = '!' WHERE password_hash IS NULL"
    )
    op.alter_column("identity_users", "password_hash", nullable=False)
    op.drop_table("identity_google_accounts")
