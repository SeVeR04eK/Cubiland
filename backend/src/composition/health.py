"""Health checks for Docker, load balancers and other orchestration."""

from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request, Response, status
from pydantic import BaseModel

from src.core.rate_limiting import limiter
from src.infrastructure.health import DependencyHealth, check_dependencies

router = APIRouter(prefix="/health", tags=["health"])

type HealthStatus = Literal["healthy", "unhealthy"]


class LivenessResponse(BaseModel):
    status: Literal["alive"] = "alive"


class DependencyStatuses(BaseModel):
    database: HealthStatus
    redis: HealthStatus
    rabbitmq: HealthStatus


class ReadinessResponse(BaseModel):
    status: HealthStatus
    timestamp: datetime
    service: str
    version: str
    dependencies: DependencyStatuses


# Both are exempt from the default rate limit. Its counters are in Redis in
# production, and it refuses requests while Redis is down. The liveness check would
# then fail because of a dependency, and the readiness check could not name it.


@router.get("/live")
@limiter.exempt
async def check_liveness() -> LivenessResponse:
    """Whether the process responds. It does not check any dependency.

    So an outage of a dependency does not restart a container that works.
    """
    return LivenessResponse()


@router.get(
    "/ready",
    responses={
        status.HTTP_503_SERVICE_UNAVAILABLE: {
            "model": ReadinessResponse,
            "description": "At least one dependency is unavailable",
        }
    },
)
@limiter.exempt
async def check_readiness(
    request: Request,
    response: Response,
    health: Annotated[DependencyHealth, Depends(check_dependencies)],
) -> ReadinessResponse:
    """Whether PostgreSQL, Redis and RabbitMQ can be reached."""
    if not health.is_ready:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return ReadinessResponse(
        status=_status(health.is_ready),
        timestamp=datetime.now(UTC),
        service=request.app.title,
        version=request.app.version,
        dependencies=DependencyStatuses(
            database=_status(health.database),
            redis=_status(health.redis),
            rabbitmq=_status(health.rabbitmq),
        ),
    )


def _status(is_healthy: bool) -> HealthStatus:
    return "healthy" if is_healthy else "unhealthy"
