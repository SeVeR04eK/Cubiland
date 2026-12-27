from collections.abc import Awaitable, Callable, Iterator
from contextlib import contextmanager
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from src.core.rate_limiting import limiter
from src.modules.community.application.chat_service import ChatService
from src.modules.community.application.exceptions import (
    CannotWriteError,
    MessageNotFoundError,
)
from src.modules.community.domain import (
    InvalidMessageError,
    InvalidReportError,
    Room,
)
from src.modules.community.presentation.chat_schemas import (
    MessageListResponse,
    MessageRequest,
    MessageResponse,
    PaginationResponse,
)
from src.modules.community.presentation.schemas import ReportRequest
from src.shared.domain import UserId


def build_chat_router(
    is_open: Callable[..., Awaitable[None]],
    current_user_id: Callable[..., Awaitable[UserId]],
    chat_service: Callable[..., Awaitable[ChatService]],
) -> APIRouter:
    """``is_open`` answers with 404 as long as the chat is not switched on."""
    router = APIRouter(prefix="/chat", tags=["chat"], dependencies=[Depends(is_open)])
    type User = Annotated[UserId, Depends(current_user_id)]
    type Chat = Annotated[ChatService, Depends(chat_service)]

    @router.get("/rooms/{room}/messages")
    async def list_messages(
        room: Room,
        _: User,
        chat: Chat,
        limit: Annotated[int, Query(ge=1, le=100)] = 50,
        offset: Annotated[int, Query(ge=0, le=100_000)] = 0,
    ) -> MessageListResponse:
        """What users have written, the newest first."""
        messages, total = await chat.list_messages(room, limit=limit, offset=offset)
        return MessageListResponse(
            items=[MessageResponse.from_posted(posted) for posted in messages],
            pagination=PaginationResponse(limit=limit, offset=offset, total=total),
        )

    @router.post(
        "/rooms/{room}/messages",
        status_code=status.HTTP_201_CREATED,
        responses={403: {"description": "Others do not see the user's profile."}},
    )
    @limiter.limit("10/minute")
    async def post_message(
        request: Request, room: Room, body: MessageRequest, user_id: User, chat: Chat
    ) -> MessageResponse:
        """Write to everyone. Only users with a visible profile can."""
        with _http_errors():
            return MessageResponse.from_posted(
                await chat.post(user_id, room, body.text)
            )

    @router.delete("/messages/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
    async def delete_message(message_id: UUID, user_id: User, chat: Chat) -> None:
        """Delete a message of one's own."""
        with _http_errors():
            await chat.delete_own(user_id, message_id)

    @router.post(
        "/messages/{message_id}/report", status_code=status.HTTP_204_NO_CONTENT
    )
    @limiter.limit("10/hour")
    async def report_message(
        request: Request,
        message_id: UUID,
        body: ReportRequest,
        user_id: User,
        chat: Chat,
    ) -> None:
        """Tell the administrators what is wrong with a message.

        A second report about the same message takes the place of the first.
        """
        with _http_errors():
            await chat.report(user_id, message_id, body.text)

    return router


@contextmanager
def _http_errors() -> Iterator[None]:
    try:
        yield
    except MessageNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    except CannotWriteError:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN) from None
    except InvalidMessageError, InvalidReportError:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT) from None
