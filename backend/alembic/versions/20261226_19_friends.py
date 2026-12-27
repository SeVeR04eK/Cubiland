"""Store whom users have added as friends, and their invitation links.

Revision ID: 20261226_19
Revises: 20261226_18
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261226_19"
down_revision: str | None = "20261226_18"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "community_friends",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("friend_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_community_friends_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["friend_id"],
            ["identity_users.id"],
            name=op.f("fk_community_friends_friend_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "user_id", "friend_id", name=op.f("pk_community_friends")
        ),
    )
    op.create_index(
        op.f("ix_community_friends_friend_id"), "community_friends", ["friend_id"]
    )
    op.create_table(
        "community_friend_links",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("code", sa.String(length=64), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_community_friend_links_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("user_id", name=op.f("pk_community_friend_links")),
        sa.UniqueConstraint("code", name=op.f("uq_community_friend_links_code")),
    )


def downgrade() -> None:
    op.drop_table("community_friend_links")
    op.drop_table("community_friends")
