"""Allow only one unused email verification token per account.

Revision ID: 20261206_01
Revises: 20261201_02
Create Date: 2026-12-06
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261206_01"
down_revision: str | None = "20261201_02"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        sa.text(
            """
            WITH ranked_tokens AS (
                SELECT
                    token_hash,
                    row_number() OVER (
                        PARTITION BY user_id
                        ORDER BY expires_at DESC, token_hash DESC
                    ) AS token_rank
                FROM identity_email_verification_tokens
                WHERE consumed_at IS NULL
            )
            UPDATE identity_email_verification_tokens AS tokens
            SET consumed_at = now()
            FROM ranked_tokens
            WHERE tokens.token_hash = ranked_tokens.token_hash
              AND ranked_tokens.token_rank > 1
            """
        )
    )
    op.create_index(
        "uq_identity_email_verification_tokens_one_unused_per_user",
        "identity_email_verification_tokens",
        ["user_id"],
        unique=True,
        postgresql_where=sa.text("consumed_at IS NULL"),
    )


def downgrade() -> None:
    op.drop_index(
        "uq_identity_email_verification_tokens_one_unused_per_user",
        table_name="identity_email_verification_tokens",
    )
