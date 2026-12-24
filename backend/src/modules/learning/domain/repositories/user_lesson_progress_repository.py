from collections.abc import Sequence
from typing import Protocol
from uuid import UUID

from src.modules.learning.domain.entities import UserLessonProgress
from src.shared.domain import UserId


class UserLessonProgressRepository(Protocol):
    """Every method is limited to one user, so no progress of another can leak."""

    async def list_for_user(self, user_id: UserId) -> list[UserLessonProgress]:
        """Return all of the user's progress, also in lessons no longer published."""
        ...

    async def list_for_lessons(
        self, user_id: UserId, lesson_ids: Sequence[UUID]
    ) -> list[UserLessonProgress]:
        """Return the user's progress; lessons without any are left out."""
        ...

    async def get_or_add_for_update(
        self, progress: UserLessonProgress
    ) -> UserLessonProgress:
        """Store the progress, unless its user already has some in the lesson.

        Return what is stored and lock it until the transaction ends.
        """
        ...

    async def update(self, progress: UserLessonProgress) -> None: ...
