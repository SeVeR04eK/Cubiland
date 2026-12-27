from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from src.infrastructure.database.base import Base


class SolveSessionModel(Base):
    __tablename__ = "solving_sessions"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("identity_users.id", ondelete="CASCADE"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(50), nullable=False)
    # Only a name: a folder begins with its first session and ends with its last.
    folder: Mapped[str | None] = mapped_column(String(50), nullable=True)
    puzzle: Mapped[str] = mapped_column(
        String(20), server_default=text("'CUBE_3'"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )

    __table_args__ = (
        # Target of the solves' foreign key. It starts with user_id, so it also
        # serves as the index for listing a user's sessions.
        UniqueConstraint("user_id", "id", name="uq_solving_sessions_user_id_id"),
        CheckConstraint(
            "puzzle IN ('CUBE_2', 'CUBE_3', 'CUBE_4')", name="puzzle_valid"
        ),
    )


class SolveModel(Base):
    __tablename__ = "solving_solves"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), nullable=False)
    session_id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), nullable=False)
    duration_ms: Mapped[int] = mapped_column(BigInteger, nullable=False)
    step_ends_ms: Mapped[list[int] | None] = mapped_column(
        ARRAY(Integer), nullable=True
    )
    penalty: Mapped[str] = mapped_column(String(20), nullable=False)
    scramble: Mapped[str | None] = mapped_column(Text, nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    reconstruction: Mapped[str | None] = mapped_column(Text, nullable=True)
    solved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )

    __table_args__ = (
        # Both columns together, so that a solve can only be in a session of
        # its own user. Deleting the session, or the account and with it the
        # session, deletes the solves.
        ForeignKeyConstraint(
            ["user_id", "session_id"],
            ["solving_sessions.user_id", "solving_sessions.id"],
            name="fk_solving_solves_user_id_solving_sessions",
            ondelete="CASCADE",
        ),
        CheckConstraint("duration_ms >= 0", name="duration_ms_not_negative"),
        CheckConstraint("penalty IN ('NONE', 'PLUS_TWO', 'DNF')", name="penalty_valid"),
        Index("ix_solving_solves_user_id_solved_at", "user_id", "solved_at"),
        Index("ix_solving_solves_session_id_solved_at", "session_id", "solved_at"),
    )
