"""Let users show their profile to others, and others report it.

Revision ID: 20261226_15
Revises: 20261226_14
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261226_15"
down_revision: str | None = "20261226_14"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Nobody has agreed to being seen yet.
    op.add_column(
        "user_profile_profiles",
        sa.Column("is_public", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.alter_column("user_profile_profiles", "is_public", server_default=None)
    op.add_column(
        "user_profile_profiles",
        sa.Column("hidden_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_table(
        "community_reports",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("reporter_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("reported_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["reporter_id"],
            ["identity_users.id"],
            name=op.f("fk_community_reports_reporter_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["reported_id"],
            ["identity_users.id"],
            name=op.f("fk_community_reports_reported_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_community_reports")),
        sa.UniqueConstraint(
            "reporter_id", "reported_id", name="uq_community_reports_reporter_reported"
        ),
    )
    op.create_index(
        op.f("ix_community_reports_reported_id"), "community_reports", ["reported_id"]
    )


def downgrade() -> None:
    op.drop_table("community_reports")
    op.drop_column("user_profile_profiles", "hidden_at")
    op.drop_column("user_profile_profiles", "is_public")
