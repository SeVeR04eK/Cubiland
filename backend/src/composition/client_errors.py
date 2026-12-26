"""Takes in the errors that happen in the browser of a user."""

import re
from typing import Annotated

import structlog
from fastapi import APIRouter, Request, status
from pydantic import AfterValidator, BaseModel, StringConstraints

from src.core.rate_limiting import limiter

logger = structlog.get_logger(__name__)

router = APIRouter(tags=["monitoring"])


# Neither pattern can start in several places of the same text, which would take
# minutes for a text that is made for it.
_QUERY = re.compile(r"([?#])([^\s'\"()<>]+)")
_WORD = re.compile(r"[^\s'\"()<>:/]+")


def _without_private_parts(text: str) -> str:
    """Remove queries, which can hold the token of an emailed link, and addresses."""
    text = _QUERY.sub(
        lambda query: query[1] + "[removed]" if "=" in query[2] else query[0], text
    )
    return _WORD.sub(
        lambda word: "[removed]" if "." in word[0].partition("@")[2] else word[0], text
    )


class ClientErrorRequest(BaseModel):
    message: Annotated[
        str,
        StringConstraints(min_length=1, max_length=500),
        AfterValidator(_without_private_parts),
    ]
    stack: (
        Annotated[
            str,
            StringConstraints(max_length=8000),
            AfterValidator(_without_private_parts),
        ]
        | None
    ) = None
    # Without the query, which can hold the token of an emailed link.
    page: Annotated[str, StringConstraints(max_length=200, pattern=r"^/[^?#]*$")]


@router.post("/client-errors", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit("10/minute")
async def report_client_error(request: Request, error: ClientErrorRequest) -> None:
    """Write the error to the log, from where it reaches the error tracking."""
    logger.error("client_error", **error.model_dump())
