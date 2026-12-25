"""HTTP wiring for the Algorithms module, which may not import Identity."""

from fastapi import APIRouter

from src.composition.user_profiles import current_user_id
from src.modules.algorithms.presentation.router import build_router


def build_algorithms_router() -> APIRouter:
    return build_router(current_user_id)
