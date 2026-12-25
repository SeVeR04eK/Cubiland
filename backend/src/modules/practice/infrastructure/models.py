from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
)
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from src.infrastructure.database.base import Base


class DrillResultModel(Base):
    __tablename__ = "practice_drill_results"

    id: Mapped[UUID] = mapped_column(PGUUID(as_uuid=True), primary_key=True)
    user_id: Mapped[UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("identity_users.id", ondelete="CASCADE"),
        nullable=False,
    )
    drill: Mapped[str] = mapped_column(String(20), nullable=False)
    case_id: Mapped[str | None] = mapped_column(String(10), nullable=True)
    attempt_count: Mapped[int] = mapped_column(Integer, nullable=False)
    success_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    average_ms: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    finished_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )

    # Which of the values a drill has is checked by the domain alone, so that a
    # new drill needs no migration.
    __table_args__ = (
        CheckConstraint("attempt_count > 0", name="attempt_count_positive"),
        CheckConstraint(
            "success_count BETWEEN 0 AND attempt_count", name="success_count_valid"
        ),
        CheckConstraint("average_ms >= 0", name="average_ms_not_negative"),
        # For the newest result of each drill of a user.
        Index(
            "ix_practice_drill_results_user_id_drill_finished_at",
            "user_id",
            "drill",
            "finished_at",
        ),
    )
