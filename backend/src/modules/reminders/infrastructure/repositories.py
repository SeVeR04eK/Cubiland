from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.reminders.domain import LessonReminder, ReminderSchedule
from src.modules.reminders.infrastructure.models import LessonReminderModel
from src.shared.domain import UserId


class SqlAlchemyLessonReminderRepository:
    """Stores who wants to be reminded, and when. Callers own the transaction."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get(self, user_id: UserId) -> LessonReminder | None:
        model = await self._session.scalar(
            select(LessonReminderModel)
            .where(LessonReminderModel.user_id == user_id.value)
            .execution_options(populate_existing=True)
        )
        return _reminder_from_model(model) if model else None

    async def save(self, reminder: LessonReminder) -> LessonReminder:
        values = _values(reminder)
        await self._session.execute(
            insert(LessonReminderModel)
            .values(id=reminder.id, user_id=reminder.user_id.value, **values)
            .on_conflict_do_update(
                index_elements=[LessonReminderModel.user_id], set_=values
            )
        )
        stored = await self.get(reminder.user_id)
        assert stored is not None
        return stored

    async def update(self, reminder: LessonReminder) -> None:
        await self._session.execute(
            update(LessonReminderModel)
            .where(LessonReminderModel.id == reminder.id)
            .values(**_values(reminder))
        )

    async def delete(self, reminder_id: UUID) -> bool:
        deleted = await self._session.scalar(
            delete(LessonReminderModel)
            .where(LessonReminderModel.id == reminder_id)
            .returning(LessonReminderModel.id)
        )
        return deleted is not None

    async def delete_for_user(self, user_id: UserId) -> None:
        await self._session.execute(
            delete(LessonReminderModel).where(
                LessonReminderModel.user_id == user_id.value
            )
        )

    async def list_due_ids(self, at: datetime, limit: int) -> list[UUID]:
        ids = await self._session.scalars(
            select(LessonReminderModel.id)
            .where(LessonReminderModel.next_at <= at)
            .order_by(LessonReminderModel.next_at)
            .limit(limit)
        )
        return list(ids)

    async def get_due_for_update(
        self, reminder_id: UUID, at: datetime
    ) -> LessonReminder | None:
        model = await self._session.scalar(
            select(LessonReminderModel)
            .where(
                LessonReminderModel.id == reminder_id,
                LessonReminderModel.next_at <= at,
            )
            .with_for_update(skip_locked=True)
            .execution_options(populate_existing=True)
        )
        return _reminder_from_model(model) if model else None


def _values(reminder: LessonReminder) -> dict[str, Any]:
    return {
        "weekdays": sorted(reminder.schedule.weekdays),
        "time": reminder.schedule.at,
        "time_zone": reminder.schedule.time_zone,
        "next_at": reminder.next_at,
        "last_sent_at": reminder.last_sent_at,
        "unanswered_count": reminder.unanswered_count,
    }


def _reminder_from_model(model: LessonReminderModel) -> LessonReminder:
    return LessonReminder(
        id=model.id,
        user_id=UserId(model.user_id),
        schedule=ReminderSchedule.of(model.weekdays, model.time, model.time_zone),
        next_at=model.next_at,
        last_sent_at=model.last_sent_at,
        unanswered_count=model.unanswered_count,
    )
