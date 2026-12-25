"""HTTP wiring for the Practice module, which may not import Identity."""

from fastapi import APIRouter

from src.composition.user_profiles import current_user_id
from src.modules.practice.presentation.router import build_router


def build_practice_router() -> APIRouter:
    return build_router(current_user_id)
