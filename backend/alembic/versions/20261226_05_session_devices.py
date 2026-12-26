"""Add the browser and the system to the sessions.

Revision ID: 20261226_05
Revises: 20261226_04
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "20261226_05"
down_revision: str | None = "20261226_04"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for name in ("browser", "system"):
        op.add_column(
            "identity_refresh_sessions",
            sa.Column(name, sa.String(length=40), nullable=True),
        )


def downgrade() -> None:
    for name in ("system", "browser"):
        op.drop_column("identity_refresh_sessions", name)
