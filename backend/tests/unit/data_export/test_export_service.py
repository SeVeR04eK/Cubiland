import asyncio
import json
from collections.abc import AsyncIterator, Sequence
from datetime import UTC, datetime
from uuid import UUID

from src.modules.data_export.application.export_service import ExportService
from src.modules.data_export.domain.repositories.user_data_repository import Record
from src.shared.domain import UserId

NOW = datetime(2026, 12, 26, 10, tzinfo=UTC)
OWNER = UserId.new()


class Repository:
    def __init__(self, *parts: tuple[str, Sequence[Record]]) -> None:
        self.parts = parts

    async def read(
        self, user_id: UserId
    ) -> AsyncIterator[tuple[str, Sequence[Record]]]:
        assert user_id == OWNER
        for part in self.parts:
            yield part


def _export(*parts: tuple[str, Sequence[Record]]) -> str:
    async def collect() -> str:
        service = ExportService(Repository(*parts), lambda: NOW)
        return "".join([text async for text in service.export(OWNER)])

    return asyncio.run(collect())


def test_parts_of_a_section_become_one_list() -> None:
    text = _export(
        ("profile", []),
        ("profile", [{"username": "speedy", "bio": "Más rápido 🧩"}]),
        ("solves", []),
        ("solves", [{"duration_ms": 1}, {"duration_ms": 2}]),
        ("solves", [{"duration_ms": 3}]),
        ("look", []),
    )

    assert json.loads(text) == {
        "exported_at": "2026-12-26T10:00:00+00:00",
        "profile": [{"username": "speedy", "bio": "Más rápido 🧩"}],
        "solves": [{"duration_ms": 1}, {"duration_ms": 2}, {"duration_ms": 3}],
        "look": [],
    }
    # One record a line, in letters that people can read.
    assert '\n{"username": "speedy", "bio": "Más rápido 🧩"}\n' in text


def test_ids_and_times_are_written_as_text() -> None:
    session = UUID("4b1f0c7e-2d57-4f0e-9a51-0b8f6f1f9a11")

    text = _export(("solves", [{"session_id": session, "solved_at": NOW}]))

    assert json.loads(text)["solves"] == [
        {
            "session_id": "4b1f0c7e-2d57-4f0e-9a51-0b8f6f1f9a11",
            "solved_at": "2026-12-26T10:00:00+00:00",
        }
    ]


def test_nothing_kept_is_still_a_valid_file() -> None:
    assert json.loads(_export()) == {"exported_at": "2026-12-26T10:00:00+00:00"}
