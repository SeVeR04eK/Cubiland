"""Let users write notes and the solution to their solves.

Revision ID: 20261226_10
Revises: 20261226_09
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261226_10"
down_revision: str | None = "20261226_09"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("solving_solves", sa.Column("note", sa.Text(), nullable=True))
    op.add_column(
        "solving_solves", sa.Column("reconstruction", sa.Text(), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("solving_solves", "reconstruction")
    op.drop_column("solving_solves", "note")
