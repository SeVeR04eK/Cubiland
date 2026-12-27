"""HTTP wiring for the Learning module, which may not import Identity."""

from fastapi import APIRouter

from src.composition.premium import has_premium
from src.composition.user_profiles import current_user_id
from src.modules.learning.presentation.router import build_router


def build_learning_router() -> APIRouter:
    return build_router(current_user_id, has_premium)
