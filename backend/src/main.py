from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.core.config import settings
from src.core.exceptions import register_exception_handlers
from src.core.logging import configure_logging
from src.infrastructure.database.engine import engine
from src.modules.identity.presentation.router import router as identity_router

configure_logging()

api_router = APIRouter(prefix="/api/v1")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Release database connections when the application shuts down."""
    try:
        yield
    finally:
        await engine.dispose()


api_app = FastAPI(
    title="Cubiland API",
    description="REST API for the Cubiland platform.",
    version="0.1.0",
    lifespan=lifespan,
)

api_router.include_router(identity_router)
api_app.include_router(api_router)
register_exception_handlers(api_app)


@api_app.get("/health", tags=["health"])
async def health_check() -> dict[str, str]:
    """Return the application process health."""
    return {"status": "ok"}


app = CORSMiddleware(
    app=api_app,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=[
        "Authorization",
        "Content-Type",
        settings.csrf_header_name,
    ],
)
