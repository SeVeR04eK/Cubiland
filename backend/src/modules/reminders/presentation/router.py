from collections.abc import Awaitable, Callable
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from src.modules.reminders.application.exceptions import ReminderNotFoundError
from src.modules.reminders.application.reminder_service import ReminderService
from src.modules.reminders.presentation.schemas import (
    LessonReminderRequest,
    LessonReminderResponse,
)
from src.shared.domain import UserId


def build_router(
    current_user_id: Callable[..., Awaitable[UserId]],
    reminder_service: Callable[..., Awaitable[ReminderService]],
) -> APIRouter:
    router = APIRouter(prefix="/learning/reminder", tags=["reminders"])
    type Reminders = Annotated[ReminderService, Depends(reminder_service)]
    type CurrentUser = Annotated[UserId, Depends(current_user_id)]

    @router.get("")
    async def get_reminder(
        user_id: CurrentUser, reminders: Reminders
    ) -> LessonReminderResponse:
        return LessonReminderResponse.from_reminder(await reminders.get(user_id))

    @router.put("")
    async def set_reminder(
        body: LessonReminderRequest, user_id: CurrentUser, reminders: Reminders
    ) -> LessonReminderResponse:
        """Turn the reminders on, or change when they come."""
        return LessonReminderResponse.from_reminder(
            await reminders.set(user_id, body.to_schedule())
        )

    @router.delete("", status_code=status.HTTP_204_NO_CONTENT)
    async def turn_reminder_off(user_id: CurrentUser, reminders: Reminders) -> None:
        await reminders.turn_off(user_id)

    # Mail programs call it for their users (RFC 8058), so the code is a part of the
    # address, and what they send in the body is left aside. All it can do is this.
    @router.post("/stop", status_code=status.HTTP_204_NO_CONTENT)
    async def stop_reminder(
        code: Annotated[UUID, Query()], reminders: Reminders
    ) -> None:
        """Turn the reminders off with the code from an email, without signing in."""
        try:
            await reminders.stop(code)
        except ReminderNotFoundError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None

    return router
