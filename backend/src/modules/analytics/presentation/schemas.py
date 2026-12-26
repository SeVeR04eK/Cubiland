from typing import Annotated

from pydantic import BaseModel, StringConstraints


class PageViewRequest(BaseModel):
    # Without the query and without ids that belong to a user.
    page: Annotated[
        str,
        StringConstraints(max_length=120, pattern=r"^/([\w:-]+(/[\w:-]+)*)?$"),
    ]
    # The host of the other site that led here, and only for the first page.
    referrer: (
        Annotated[str, StringConstraints(max_length=100, pattern=r"^[a-z0-9.-]+$")]
        | None
    ) = None
