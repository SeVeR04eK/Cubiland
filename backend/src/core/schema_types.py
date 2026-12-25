"""Field types that the request schemas of several modules use."""

from datetime import UTC, datetime
from typing import Annotated

from pydantic import AfterValidator, AwareDatetime


def _to_utc(value: datetime) -> datetime:
    try:
        return value.astimezone(UTC)
    except OverflowError:
        # For example year 1 with a positive offset.
        raise ValueError("The date is out of range.") from None


type UtcDatetime = Annotated[AwareDatetime, AfterValidator(_to_utc)]
