"""HTTP wiring for the Solving module, which may not import Identity."""

from fastapi import APIRouter

from src.composition.user_profiles import current_user_id
from src.modules.solving.presentation.router import build_router


def build_solving_router() -> APIRouter:
    return build_router(current_user_id)
