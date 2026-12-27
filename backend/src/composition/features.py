"""Parts of the product that wait for a decision and are switched on by a setting."""

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field

from src.core.config import settings

router = APIRouter(prefix="/features", tags=["features"])


class FeaturesResponse(BaseModel):
    chat: bool = Field(description="Whether users can write to each other.")
    premium: bool = Field(
        description="Whether some parts need a subscription. If not, all are free."
    )
    google_sign_in: bool = Field(
        description="Whether a Google account can take the place of a password."
    )
    bluetooth: bool = Field(
        description="Whether the timer can be connected with timers and cubes."
    )


@router.get("")
async def get_features() -> FeaturesResponse:
    """What the frontend may offer."""
    return FeaturesResponse(
        chat=settings.chat_enabled,
        premium=settings.premium_enabled,
        google_sign_in=settings.google_sign_in_enabled,
        bluetooth=settings.bluetooth_enabled,
    )


async def chat_is_on() -> None:
    if not settings.chat_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)


async def premium_is_on() -> None:
    if not settings.premium_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
