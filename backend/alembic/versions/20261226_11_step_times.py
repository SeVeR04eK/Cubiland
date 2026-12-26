"""Keep when each step of a solve ended.

Revision ID: 20261226_11
Revises: 20261226_10
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261226_11"
down_revision: str | None = "20261226_10"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "solving_solves",
        sa.Column("step_ends_ms", postgresql.ARRAY(sa.Integer()), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("solving_solves", "step_ends_ms")
