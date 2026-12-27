from datetime import date, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from src.infrastructure.database.base import Base


class ReportModel(Base):
    __tablename__ = "community_reports"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True)
    reporter_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("identity_users.id", ondelete="CASCADE"),
        nullable=False,
    )
    reported_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("identity_users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    text: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    # Not a foreign key, because the report outlives the message.
    message_id: Mapped[UUID | None] = mapped_column(
        PGUUID(as_uuid=True), nullable=True, index=True
    )
    message_text: Mapped[str | None] = mapped_column(Text, nullable=True)

    __table_args__ = (
        # Also one report without a message, which is about the profile.
        UniqueConstraint(
            "reporter_id",
            "reported_id",
            "message_id",
            name="uq_community_reports_reporter_reported_message",
            postgresql_nulls_not_distinct=True,
        ),
        CheckConstraint(
            "(message_id IS NULL) = (message_text IS NULL)", name="message_complete"
        ),
    )


class MessageModel(Base):
    __tablename__ = "community_messages"
    __table_args__ = (
        Index("ix_community_messages_room_created_at_id", "room", "created_at", "id"),
        Index("ix_community_messages_created_at", "created_at"),
    )

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True)
    # Which rooms there are is checked by the domain alone.
    room: Mapped[str] = mapped_column(String(20), nullable=False)
    author_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("identity_users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    text: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )


class StandingModel(Base):
    __tablename__ = "community_standings"

    # Both together are the key, so a user has one place on a board.
    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("identity_users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    # Which boards there are is checked by the domain alone.
    board: Mapped[str] = mapped_column(String(20), primary_key=True)
    value: Mapped[int] = mapped_column(Integer, nullable=False)

    __table_args__ = (Index("ix_community_standings_board_value", "board", "value"),)


class CompetitionModel(Base):
    __tablename__ = "community_competitions"

    # Its Monday.
    week: Mapped[date] = mapped_column(Date, primary_key=True)
    cubes: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False)


class CompetitionEntryModel(Base):
    __tablename__ = "community_competition_entries"
    __table_args__ = (
        Index(
            "ix_community_competition_entries_week_average_best",
            "week",
            "average_ms",
            "best_ms",
        ),
    )

    # Both together are the key, so a user has one entry in a week.
    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("identity_users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    week: Mapped[date] = mapped_column(Date, primary_key=True)
    # Of each solve, in the order of the cubes.
    durations_ms: Mapped[list[int]] = mapped_column(ARRAY(BigInteger), nullable=False)
    penalties: Mapped[list[str]] = mapped_column(ARRAY(String(20)), nullable=False)
    finished_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Both follow from the solves and are stored to rank the entries. NULL stands
    # for a DNF, or for an entry that is not finished.
    average_ms: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    best_ms: Mapped[int | None] = mapped_column(BigInteger, nullable=True)


class FriendModel(Base):
    """That one user has added another. Two rows make a friendship."""

    __tablename__ = "community_friends"

    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("identity_users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    friend_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("identity_users.id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )


class FriendLinkModel(Base):
    __tablename__ = "community_friend_links"

    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("identity_users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    # Not a hash, because its owner has to see it again.
    code: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
