"""Remember when a user last changed the password.

Revision ID: 20261226_03
Revises: 20261226_02
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261226_03"
down_revision: str | None = "20261226_02"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "identity_users",
        sa.Column("password_changed_at", sa.DateTime(timezone=True), nullable=True),
    )
    # A used reset link was a change, too. A link that a newer one replaced
    # carries the time at which the newer one was created.
    op.execute(
        """
        UPDATE identity_users AS account
        SET password_changed_at = used.consumed_at
        FROM (
            SELECT token.user_id, max(token.consumed_at) AS consumed_at
            FROM identity_password_reset_tokens AS token
            WHERE token.consumed_at IS NOT NULL
              AND NOT EXISTS (
                  SELECT 1
                  FROM identity_password_reset_tokens AS newer
                  WHERE newer.user_id = token.user_id
                    AND newer.created_at = token.consumed_at
              )
            GROUP BY token.user_id
        ) AS used
        WHERE used.user_id = account.id
        """
    )


def downgrade() -> None:
    op.drop_column("identity_users", "password_changed_at")
