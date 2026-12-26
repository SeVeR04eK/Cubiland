"""Let users put their solve sessions into folders.

Revision ID: 20261226_09
Revises: 20261226_08
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261226_09"
down_revision: str | None = "20261226_08"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "solving_sessions", sa.Column("folder", sa.String(length=50), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("solving_sessions", "folder")
