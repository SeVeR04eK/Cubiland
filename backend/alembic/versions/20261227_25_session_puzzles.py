"""Say for each session which cube its solves are made with.

Revision ID: 20261227_25
Revises: 20261227_24
Create Date: 2026-12-27
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261227_25"
down_revision: str | None = "20261227_24"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Until now there was only the 3×3×3.
    op.add_column(
        "solving_sessions",
        sa.Column(
            "puzzle",
            sa.String(20),
            server_default=sa.text("'CUBE_3'"),
            nullable=False,
        ),
    )
    op.create_check_constraint(
        op.f("ck_solving_sessions_puzzle_valid"),
        "solving_sessions",
        "puzzle IN ('CUBE_2', 'CUBE_3', 'CUBE_4')",
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("ck_solving_sessions_puzzle_valid"), "solving_sessions", type_="check"
    )
    op.drop_column("solving_sessions", "puzzle")
