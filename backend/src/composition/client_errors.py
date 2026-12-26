"""Takes in the errors that happen in the browser of a user."""

from typing import Annotated

import structlog
from fastapi import APIRouter, Request, status
from pydantic import BaseModel, StringConstraints

from src.core.rate_limiting import limiter

logger = structlog.get_logger(__name__)

router = APIRouter(tags=["monitoring"])


class ClientErrorRequest(BaseModel):
    message: Annotated[str, StringConstraints(min_length=1, max_length=500)]
    stack: Annotated[str, StringConstraints(max_length=8000)] | None = None
    # Without the query, which can hold the token of an emailed link.
    page: Annotated[str, StringConstraints(max_length=200, pattern=r"^/[^?#]*$")]


@router.post("/client-errors", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit("10/minute")
async def report_client_error(request: Request, error: ClientErrorRequest) -> None:
    """Write the error to the log, from where it reaches the error tracking."""
    logger.error("client_error", **error.model_dump())
