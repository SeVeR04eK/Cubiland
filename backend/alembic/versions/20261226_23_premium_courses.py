"""Mark the courses that belong to Premium.

Revision ID: 20261226_23
Revises: 20261226_22
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261226_23"
down_revision: str | None = "20261226_22"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "learning_courses",
        sa.Column(
            "needs_premium",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_column("learning_courses", "needs_premium")
