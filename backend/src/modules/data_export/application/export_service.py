import json
from collections.abc import AsyncIterator, Callable
from datetime import datetime

from src.modules.data_export.domain.repositories.user_data_repository import (
    UserDataRepository,
)
from src.shared.domain import UserId


class ExportService:
    """Writes what is kept about a user as one JSON object."""

    def __init__(
        self, repository: UserDataRepository, clock: Callable[[], datetime]
    ) -> None:
        self._repository = repository
        self._clock = clock

    async def export(self, user_id: UserId) -> AsyncIterator[str]:
        """The text in parts. Every section is a list with one record a line."""
        yield f'{{\n"exported_at": {_json(self._clock())}'
        current: str | None = None
        is_empty = True
        async for section, records in self._repository.read(user_id):
            if section != current:
                yield f"{_end_of(current, is_empty)},\n{_json(section)}: ["
                current, is_empty = section, True
            for record in records:
                yield f"{'' if is_empty else ','}\n{_json(dict(record))}"
                is_empty = False
        yield f"{_end_of(current, is_empty)}\n}}\n"


def _end_of(section: str | None, is_empty: bool) -> str:
    if section is None:
        return ""
    return "]" if is_empty else "\n]"


def _json(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, default=_plain)


def _plain(value: object) -> str:
    return value.isoformat() if isinstance(value, datetime) else str(value)
