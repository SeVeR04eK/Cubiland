"""Field types that the request schemas of several modules use."""

from datetime import UTC, datetime
from functools import cache
from typing import Annotated
from zoneinfo import available_timezones

from pydantic import AfterValidator, AwareDatetime
from pydantic.json_schema import JsonDict
from pydantic_core import PydanticCustomError


def _to_utc(value: datetime) -> datetime:
    try:
        return value.astimezone(UTC)
    except OverflowError:
        # For example year 1 with a positive offset.
        raise ValueError("The date is out of range.") from None


type UtcDatetime = Annotated[AwareDatetime, AfterValidator(_to_utc)]


@cache
def _time_zone_names() -> frozenset[str]:
    # Reads a directory, so it is done only once.
    return frozenset(available_timezones())


def _known_time_zone(name: str) -> str:
    # Compared with the known names, because ZoneInfo opens a file with the name
    # it is given. A client must not decide which, and some names, such as very
    # long ones, fail with an OSError instead of "not found".
    if name not in _time_zone_names():
        raise ValueError("Must be the name of an IANA time zone.")
    return name


type TimeZoneName = Annotated[str, AfterValidator(_known_time_zone)]


def omit_null_from_schema(schema: JsonDict) -> None:
    """Document an optional, non-nullable field without ``null``.

    The field's None default would otherwise put ``null`` (and a null
    default) into the OpenAPI contract, although the API rejects it.
    """
    branches = schema.pop("anyOf", [])
    if isinstance(branches, list):
        for branch in branches:
            if isinstance(branch, dict) and branch.get("type") != "null":
                schema.update(branch)
    schema.pop("default", None)


def reject_null[Value](value: Value | None) -> Value:
    """Reject a null in an optional field, whose None only marks it as omitted.

    Defaults are not validated, so a validator sees only a null the client sent.
    """
    if value is None:
        raise PydanticCustomError("null_not_allowed", "Field cannot be null.")
    return value
