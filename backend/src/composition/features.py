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


@router.get("")
async def get_features() -> FeaturesResponse:
    """What the frontend may offer."""
    return FeaturesResponse(
        chat=settings.chat_enabled, premium=settings.premium_enabled
    )


async def chat_is_on() -> None:
    if not settings.chat_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)


async def premium_is_on() -> None:
    if not settings.premium_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
