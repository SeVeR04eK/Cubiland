"""Store which images were uploaded, and let profiles refer to them.

Revision ID: 20261226_14
Revises: 20261226_13
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261226_14"
down_revision: str | None = "20261226_13"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "media_assets",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("size", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_media_assets")),
    )
    # No route could set it so far, so a value would refer to nothing.
    op.execute("UPDATE user_profile_profiles SET avatar_media_id = NULL")
    op.create_foreign_key(
        op.f("fk_user_profile_profiles_avatar_media_id_media_assets"),
        "user_profile_profiles",
        "media_assets",
        ["avatar_media_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("fk_user_profile_profiles_avatar_media_id_media_assets"),
        "user_profile_profiles",
        type_="foreignkey",
    )
    op.drop_table("media_assets")
