"""Store who pays for Premium.

Revision ID: 20261226_22
Revises: 20261226_21
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261226_22"
down_revision: str | None = "20261226_21"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "premium_accounts",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("customer_id", sa.String(length=255), nullable=False),
        sa.Column("plan", sa.String(length=20), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("period_ends_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_cancelled", sa.Boolean(), nullable=True),
        sa.Column("is_past_due", sa.Boolean(), nullable=True),
        sa.CheckConstraint(
            "num_nonnulls(plan, started_at, period_ends_at, is_cancelled, is_past_due)"
            " IN (0, 5)",
            name=op.f("ck_premium_accounts_subscription_complete"),
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_premium_accounts_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("user_id", name=op.f("pk_premium_accounts")),
        sa.UniqueConstraint(
            "customer_id", name=op.f("uq_premium_accounts_customer_id")
        ),
    )


def downgrade() -> None:
    # Who has paid cannot be found out from this database afterwards. The payment
    # service still knows it.
    op.drop_table("premium_accounts")
