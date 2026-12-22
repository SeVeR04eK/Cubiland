"""Add courses, course sections and lessons.

Revision ID: 20261222_01
Revises: 20261207_02
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "20261222_01"
down_revision: str | None = "20261207_02"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "learning_courses",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("puzzle", sa.String(length=20), nullable=False),
        sa.Column("skill_level", sa.String(length=20), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "skill_level IN ('BEGINNER', 'INTERMEDIATE', 'ADVANCED')",
            name=op.f("ck_learning_courses_skill_level_valid"),
        ),
        sa.CheckConstraint(
            "status <> 'PUBLISHED' OR published_at IS NOT NULL",
            name=op.f("ck_learning_courses_published_at_set"),
        ),
        sa.CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')",
            name=op.f("ck_learning_courses_status_valid"),
        ),
        sa.CheckConstraint(
            "position >= 1", name=op.f("ck_learning_courses_position_positive")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_learning_courses")),
    )
    op.create_table(
        "learning_course_sections",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("course_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "position >= 1", name=op.f("ck_learning_course_sections_position_positive")
        ),
        sa.ForeignKeyConstraint(
            ["course_id"],
            ["learning_courses.id"],
            name=op.f("fk_learning_course_sections_course_id_learning_courses"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_learning_course_sections")),
    )
    op.create_index(
        op.f("ix_learning_course_sections_course_id"),
        "learning_course_sections",
        ["course_id"],
    )
    op.create_table(
        "learning_lessons",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("section_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("content", postgresql.JSONB(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "status <> 'PUBLISHED' OR published_at IS NOT NULL",
            name=op.f("ck_learning_lessons_published_at_set"),
        ),
        sa.CheckConstraint(
            "status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')",
            name=op.f("ck_learning_lessons_status_valid"),
        ),
        sa.CheckConstraint(
            "position >= 1", name=op.f("ck_learning_lessons_position_positive")
        ),
        sa.ForeignKeyConstraint(
            ["section_id"],
            ["learning_course_sections.id"],
            name=op.f("fk_learning_lessons_section_id_learning_course_sections"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_learning_lessons")),
    )
    op.create_index(
        op.f("ix_learning_lessons_section_id"), "learning_lessons", ["section_id"]
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_learning_lessons_section_id"), table_name="learning_lessons")
    op.drop_table("learning_lessons")
    op.drop_index(
        op.f("ix_learning_course_sections_course_id"),
        table_name="learning_course_sections",
    )
    op.drop_table("learning_course_sections")
    op.drop_table("learning_courses")
