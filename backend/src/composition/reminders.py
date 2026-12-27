"""Wiring of the lesson reminders, which know no other module.

What is next comes from Learning, the address and the outbox from Identity.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.composition.task_session import task_session
from src.composition.user_profiles import current_user_id
from src.core.config import settings
from src.infrastructure.database.session import get_session
from src.modules.identity.application.email_outbox import (
    EmailDeliveryMessage,
    EmailText,
)
from src.modules.identity.infrastructure.email_outbox_repository import (
    SqlAlchemyEmailOutboxRepository,
)
from src.modules.identity.infrastructure.repositories import SqlAlchemyUserRepository
from src.modules.learning.application.next_lesson_service import NextLessonService
from src.modules.learning.infrastructure.unit_of_work import (
    SqlAlchemyLearningUnitOfWork,
)
from src.modules.premium.infrastructure.repositories import (
    SqlAlchemyPremiumAccountRepository,
)
from src.modules.reminders.application.contracts import (
    Learner,
    NextLesson,
    ReminderEmail,
)
from src.modules.reminders.application.reminder_sender import ReminderSender
from src.modules.reminders.application.reminder_service import ReminderService
from src.modules.reminders.infrastructure.unit_of_work import (
    SqlAlchemyRemindersUnitOfWork,
)
from src.modules.reminders.presentation.router import build_router
from src.modules.user_profiles.infrastructure.repositories import (
    SqlAlchemyUserProfileRepository,
    SqlAlchemyUserSettingsRepository,
)
from src.shared.clock import Clock, SystemClock
from src.shared.domain import UserId
from src.shared.language import Language


class StoredLearners:
    """Reads in the transaction of the sender, so none of these may begin their own."""

    def __init__(self, session: AsyncSession, clock: Clock) -> None:
        self._users = SqlAlchemyUserRepository(session)
        self._profiles = SqlAlchemyUserProfileRepository(session)
        self._settings = SqlAlchemyUserSettingsRepository(session)
        self._lessons = NextLessonService(SqlAlchemyLearningUnitOfWork(session))
        self._premium = SqlAlchemyPremiumAccountRepository(session)
        self._clock = clock

    async def find(self, user_id: UserId) -> Learner | None:
        user = await self._users.get_by_id(user_id)
        profile = await self._profiles.get_by_user_id(user_id)
        if profile is None or user is None or not (user.is_active and user.is_verified):
            return None
        state = await self._lessons.find(
            user_id, has_premium=await self._has_premium(user_id)
        )
        following = state.next_lesson
        return Learner(
            name=profile.display_name,
            last_lesson_at=state.last_lesson_at,
            next_lesson=NextLesson(
                course_id=following.course.id,
                lesson_id=following.lesson.id,
                title=following.lesson.title,
                objective=following.lesson.content.objective,
                course_title=following.course.title,
                number=following.number,
                lesson_count=following.lesson_count,
            )
            if following
            else None,
            has_lessons_left=state.has_lessons_left,
            language=await self._language(user_id),
        )

    async def _language(self, user_id: UserId) -> Language:
        user_settings = await self._settings.get(user_id)
        return (user_settings and user_settings.data.language) or Language.ENGLISH

    async def _has_premium(self, user_id: UserId) -> bool:
        if not settings.premium_enabled:
            return True
        account = await self._premium.get(user_id)
        subscription = account.subscription if account else None
        return subscription is not None and subscription.is_active(self._clock.now())


class OutboxReminderEmails:
    def __init__(self, session: AsyncSession) -> None:
        self._users = SqlAlchemyUserRepository(session)
        self._outbox = SqlAlchemyEmailOutboxRepository(session)

    async def queue(self, user_id: UserId, email: ReminderEmail) -> None:
        user = await self._users.get_by_id(user_id)
        if user is None:
            return
        await self._outbox.add(
            EmailDeliveryMessage.create(
                user_id,
                user.email,
                EmailText(email.subject, email.body),
                email.unsubscribe_url,
            )
        )


async def get_reminder_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> ReminderService:
    return ReminderService(SqlAlchemyRemindersUnitOfWork(session), SystemClock())


def build_reminder_sender(session: AsyncSession, clock: Clock) -> ReminderSender:
    return ReminderSender(
        SqlAlchemyRemindersUnitOfWork(session),
        StoredLearners(session, clock),
        OutboxReminderEmails(session),
        clock,
        settings.frontend_url.rstrip("/"),
    )


@asynccontextmanager
async def open_reminder_sender() -> AsyncIterator[ReminderSender]:
    """The sender with a connection of its own, for a task."""
    async with task_session() as session:
        yield build_reminder_sender(session, SystemClock())


def build_reminders_router() -> APIRouter:
    return build_router(current_user_id, get_reminder_service)
