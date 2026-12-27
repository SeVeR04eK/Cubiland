from datetime import datetime
from typing import Annotated, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from src.modules.community.application.chat_service import PostedMessage
from src.modules.community.domain import MAX_MESSAGE_LENGTH
from src.modules.community.presentation.schemas import PersonResponse


class MessageRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=1, max_length=MAX_MESSAGE_LENGTH
        ),
    ] = Field(description="Plain text.")


class MessageResponse(BaseModel):
    id: UUID
    person: PersonResponse
    text: str
    created_at: datetime

    @classmethod
    def from_posted(cls, posted: PostedMessage) -> Self:
        return cls(
            id=posted.message.id,
            person=PersonResponse.from_profile(posted.author),
            text=posted.message.text,
            created_at=posted.message.created_at,
        )


class PaginationResponse(BaseModel):
    limit: int
    offset: int
    total: int


class MessageListResponse(BaseModel):
    items: list[MessageResponse]
    pagination: PaginationResponse
