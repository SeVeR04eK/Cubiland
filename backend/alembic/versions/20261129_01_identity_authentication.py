"""Add identity authentication and registration persistence.

Revision ID: 20261129_01
Revises:
Create Date: 2026-11-29
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261129_01"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "identity_users",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("password_hash", sa.String(length=1024), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("is_verified", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_identity_users")),
        sa.UniqueConstraint("email", name="uq_identity_users_email"),
    )
    op.create_table(
        "identity_roles",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(length=32), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_identity_roles")),
        sa.UniqueConstraint("name", name="uq_identity_roles_name"),
    )
    op.create_table(
        "identity_user_roles",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("role_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["role_id"],
            ["identity_roles.id"],
            name=op.f("fk_identity_user_roles_role_id_identity_roles"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_identity_user_roles_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "user_id",
            "role_id",
            name=op.f("pk_identity_user_roles"),
        ),
    )
    op.create_table(
        "identity_refresh_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("token_family_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "replaced_by_session_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
        sa.ForeignKeyConstraint(
            ["replaced_by_session_id"],
            ["identity_refresh_sessions.id"],
            name=op.f(
                "fk_identity_refresh_sessions_replaced_by_session_id_identity_refresh_sessions"
            ),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_identity_refresh_sessions_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "id",
            name=op.f("pk_identity_refresh_sessions"),
        ),
        sa.UniqueConstraint(
            "token_hash", name=op.f("uq_identity_refresh_sessions_token_hash")
        ),
        sa.UniqueConstraint(
            "replaced_by_session_id",
            name="uq_identity_refresh_sessions_replaced_by",
        ),
    )
    op.create_index(
        op.f("ix_identity_refresh_sessions_expires_at"),
        "identity_refresh_sessions",
        ["expires_at"],
    )
    op.create_index(
        op.f("ix_identity_refresh_sessions_revoked_at"),
        "identity_refresh_sessions",
        ["revoked_at"],
    )
    op.create_index(
        op.f("ix_identity_refresh_sessions_token_family_id"),
        "identity_refresh_sessions",
        ["token_family_id"],
    )
    op.create_index(
        op.f("ix_identity_refresh_sessions_user_id"),
        "identity_refresh_sessions",
        ["user_id"],
    )
    op.create_table(
        "user_profile_profiles",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("username", sa.String(length=30), nullable=False),
        sa.Column("display_name", sa.String(length=128), nullable=False),
        sa.Column("avatar_media_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("bio", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["identity_users.id"],
            name=op.f("fk_user_profile_profiles_user_id_identity_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint(
            "id",
            name=op.f("pk_user_profile_profiles"),
        ),
        sa.UniqueConstraint("user_id", name=op.f("uq_user_profile_profiles_user_id")),
        sa.UniqueConstraint("username", name="uq_user_profile_profiles_username"),
    )
    op.execute(sa.text("INSERT INTO identity_roles (name) VALUES ('USER'), ('ADMIN')"))


def downgrade() -> None:
    op.drop_table("user_profile_profiles")
    op.drop_index(
        op.f("ix_identity_refresh_sessions_user_id"),
        table_name="identity_refresh_sessions",
    )
    op.drop_index(
        op.f("ix_identity_refresh_sessions_token_family_id"),
        table_name="identity_refresh_sessions",
    )
    op.drop_index(
        op.f("ix_identity_refresh_sessions_revoked_at"),
        table_name="identity_refresh_sessions",
    )
    op.drop_index(
        op.f("ix_identity_refresh_sessions_expires_at"),
        table_name="identity_refresh_sessions",
    )
    op.drop_table("identity_refresh_sessions")
    op.drop_table("identity_user_roles")
    op.drop_table("identity_roles")
    op.drop_table("identity_users")
