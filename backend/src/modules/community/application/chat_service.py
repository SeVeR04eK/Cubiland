from dataclasses import dataclass
from uuid import UUID, uuid4

from src.modules.community.application.exceptions import (
    CannotWriteError,
    MessageNotFoundError,
)
from src.modules.community.application.unit_of_work import CommunityUnitOfWork
from src.modules.community.domain import (
    MESSAGES_KEPT_FOR,
    Message,
    Report,
    ReportedMessage,
    Room,
    tidy,
)
from src.modules.user_profiles.domain import UserProfile
from src.shared.clock import Clock
from src.shared.domain import UserId


@dataclass(frozen=True, slots=True, kw_only=True)
class PostedMessage:
    message: Message
    author: UserProfile


class ChatService:
    """Rooms in which users write to everyone.

    A message shows its author, so it is seen only as long as others see the
    profile of its author.
    """

    def __init__(self, unit_of_work: CommunityUnitOfWork, clock: Clock) -> None:
        self._unit_of_work = unit_of_work
        self._clock = clock

    async def list_messages(
        self, room: Room, *, limit: int, offset: int
    ) -> tuple[list[PostedMessage], int]:
        """A part of them, the newest first, and how many there are."""
        async with self._unit_of_work.transaction() as work:
            messages = await work.messages.list_newest(room, limit=limit, offset=offset)
            total = await work.messages.count(room)
            authors = {
                profile.user_id: profile
                for profile in await work.profiles.list_by_user_ids(
                    {message.author_id for message in messages}
                )
                if profile.is_visible
            }
        return [
            PostedMessage(message=message, author=authors[message.author_id])
            for message in messages
            # Between the two queries an author can turn private or delete the account.
            if message.author_id in authors
        ], total

    async def post(self, user_id: UserId, room: Room, text: str) -> PostedMessage:
        """Raises ``CannotWriteError`` or ``InvalidMessageError``."""
        message = Message(
            id=uuid4(),
            room=room,
            author_id=user_id,
            text=tidy(text),
            created_at=self._clock.now(),
        )
        async with self._unit_of_work.transaction() as work:
            author = await work.profiles.get_by_user_id(user_id)
            if author is None or not author.is_visible:
                raise CannotWriteError()
            await work.messages.add(message)
        return PostedMessage(message=message, author=author)

    async def delete_own(self, user_id: UserId, message_id: UUID) -> None:
        async with self._unit_of_work.transaction() as work:
            message = await work.messages.get(message_id)
            if message is None or message.author_id != user_id:
                raise MessageNotFoundError()
            await work.messages.delete(message_id)

    async def report(self, reporter_id: UserId, message_id: UUID, text: str) -> None:
        """Tell the administrators about a message.

        Raises ``MessageNotFoundError`` or ``InvalidReportError``.
        """
        async with self._unit_of_work.transaction() as work:
            message = await work.messages.get(message_id)
            if message is None:
                raise MessageNotFoundError()
            await work.reports.put(
                Report(
                    id=uuid4(),
                    reporter_id=reporter_id,
                    reported_id=message.author_id,
                    text=text,
                    created_at=self._clock.now(),
                    message=ReportedMessage(id=message.id, text=message.text),
                )
            )

    async def delete_old(self) -> int:
        """Delete the messages that were kept long enough, and count them."""
        async with self._unit_of_work.transaction() as work:
            return await work.messages.delete_before(
                self._clock.now() - MESSAGES_KEPT_FOR
            )
