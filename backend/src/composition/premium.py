"""HTTP wiring for the Premium module, and the check for what belongs to it.

While Premium is switched off, everything is open to everyone.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.composition.features import premium_is_on
from src.composition.premium_access import build_premium_service
from src.composition.user_profiles import current_user_id, viewer_id
from src.core.config import settings
from src.infrastructure.database.session import get_session
from src.modules.premium.application.premium_service import PremiumService
from src.modules.premium.presentation.router import build_router
from src.shared.domain import UserId


async def get_premium_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> PremiumService:
    return build_premium_service(session)


async def premium_user_id(
    user_id: Annotated[UserId, Depends(current_user_id)],
    premium: Annotated[PremiumService, Depends(get_premium_service)],
) -> UserId:
    """``current_user_id`` for a route that only users with Premium may call."""
    if settings.premium_enabled and await premium.find_active(user_id) is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="This belongs to Premium."
        )
    return user_id


async def has_premium(
    user_id: Annotated[UserId | None, Depends(viewer_id)],
    premium: Annotated[PremiumService, Depends(get_premium_service)],
) -> bool:
    """Whether what belongs to Premium is open to the caller.

    For routes that need Premium only sometimes, and that visitors can call.
    """
    if not settings.premium_enabled:
        return True
    return user_id is not None and await premium.find_active(user_id) is not None


def build_premium_router() -> APIRouter:
    return build_router(premium_is_on, current_user_id, get_premium_service)
