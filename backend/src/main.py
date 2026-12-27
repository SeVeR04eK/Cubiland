from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import redis.asyncio as redis_async
from fastapi import APIRouter, Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi.errors import RateLimitExceeded

from src.composition.algorithms import build_algorithms_router
from src.composition.analytics import build_admin_visits_router
from src.composition.client_errors import router as client_errors_router
from src.composition.community import build_community_router
from src.composition.content_management import build_admin_courses_router
from src.composition.data_export import build_data_export_router
from src.composition.features import router as features_router
from src.composition.health import router as health_router
from src.composition.learning import build_learning_router
from src.composition.media import build_media_router, build_user_profiles_router
from src.composition.news import build_news_router
from src.composition.practice import build_practice_router
from src.composition.premium import build_premium_router
from src.composition.progression import build_progression_router
from src.composition.reminders import build_reminders_router
from src.composition.shop import build_shop_router
from src.composition.solving import build_solving_router
from src.composition.statistics import build_statistics_router
from src.core.config import settings
from src.core.exceptions import register_exception_handlers
from src.core.logging import configure_logging
from src.core.rate_limiting import (
    enforce_default_rate_limit,
    limiter,
    rate_limit_exceeded_handler,
)
from src.infrastructure.database.engine import engine
from src.infrastructure.error_tracking import start_error_tracking
from src.infrastructure.redis import close_redis_client, initialize_redis_client
from src.modules.analytics.presentation.router import router as analytics_router
from src.modules.identity.presentation.cookies import CSRF_HEADER_NAME
from src.modules.identity.presentation.google_router import router as google_router
from src.modules.identity.presentation.router import router as identity_router

configure_logging()
start_error_tracking()

api_router = APIRouter(prefix="/api/v1")


async def validate_production_redis() -> None:
    if settings.environment != "production":
        return
    if settings.redis_url is None:
        raise RuntimeError(
            "REDIS_URL must be configured in production for rate limiting."
        )
    redis = redis_async.from_url(
        settings.redis_url.get_secret_value(),
        socket_connect_timeout=2,
        socket_timeout=2,
    )
    try:
        await redis.ping()
    except Exception as error:
        raise RuntimeError(
            "Redis must be reachable in production for rate limiting."
        ) from error
    finally:
        await redis.aclose()


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Release database connections and Redis client when the application shuts down."""
    try:
        await validate_production_redis()
        await initialize_redis_client()
        yield
    finally:
        await engine.dispose()
        await close_redis_client()


api_app = FastAPI(
    title="Cubiland API",
    description="REST API for the Cubiland platform.",
    version="0.1.0",
    lifespan=lifespan,
    dependencies=[Depends(enforce_default_rate_limit)],
)

api_router.include_router(identity_router)
api_router.include_router(google_router)
api_router.include_router(build_user_profiles_router())
api_router.include_router(build_media_router())
api_router.include_router(build_community_router())
api_router.include_router(build_learning_router())
api_router.include_router(build_solving_router())
api_router.include_router(build_statistics_router())
api_router.include_router(build_practice_router())
api_router.include_router(build_algorithms_router())
api_router.include_router(build_progression_router())
api_router.include_router(build_shop_router())
api_router.include_router(build_news_router())
api_router.include_router(build_premium_router())
api_router.include_router(build_reminders_router())
api_router.include_router(build_data_export_router())
api_router.include_router(build_admin_courses_router())
api_router.include_router(build_admin_visits_router())
api_router.include_router(features_router)
api_router.include_router(client_errors_router)
api_router.include_router(analytics_router)
api_app.include_router(api_router)
api_app.include_router(health_router)
api_app.state.limiter = limiter
api_app.add_exception_handler(
    RateLimitExceeded,
    rate_limit_exceeded_handler,
)
register_exception_handlers(api_app)
# CORS wraps the whole FastAPI app instead of using add_middleware(). The 500
# responses from the catch-all Exception handler are rendered by Starlette's
# outermost ServerErrorMiddleware, which add_middleware() middleware never
# sees. Tests should use api_app.
app = CORSMiddleware(
    app=api_app,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=[
        "Authorization",
        "Content-Type",
        CSRF_HEADER_NAME,
    ],
)
