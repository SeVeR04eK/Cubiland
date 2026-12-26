"""Tell which courses are edited in the admin panel.

Revision ID: 20261226_13
Revises: 20261226_12
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261226_13"
down_revision: str | None = "20261226_12"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "learning_courses",
        sa.Column("source", sa.String(20), nullable=False, server_default="FILES"),
    )
    op.create_check_constraint(
        op.f("ck_learning_courses_source_valid"),
        "learning_courses",
        "source IN ('FILES', 'PANEL')",
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("ck_learning_courses_source_valid"), "learning_courses", type_="check"
    )
    op.drop_column("learning_courses", "source")
