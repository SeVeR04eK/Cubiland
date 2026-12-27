"""Store the articles of the news.

Revision ID: 20261226_20
Revises: 20261226_19
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261226_20"
down_revision: str | None = "20261226_19"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "news_articles",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("source_name", sa.String(length=100), nullable=True),
        sa.Column("source_url", sa.String(length=500), nullable=True),
        sa.Column("is_published", sa.Boolean(), nullable=False),
        sa.Column("slug", sa.String(length=80), nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "(source_name IS NULL) = (source_url IS NULL)",
            name=op.f("ck_news_articles_source_complete"),
        ),
        sa.CheckConstraint(
            "NOT is_published OR (slug IS NOT NULL AND published_at IS NOT NULL)",
            name=op.f("ck_news_articles_published_with_address"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_news_articles")),
        sa.UniqueConstraint("slug", name=op.f("uq_news_articles_slug")),
    )
    op.create_index(
        "ix_news_articles_published",
        "news_articles",
        ["published_at", "id"],
        postgresql_where=sa.text("is_published"),
    )


def downgrade() -> None:
    op.drop_table("news_articles")
