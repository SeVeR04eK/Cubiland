from datetime import UTC, datetime
from uuid import uuid4

import pytest

from src.modules.community.domain import MAX_REPORT_LENGTH, InvalidReportError, Report
from src.shared.domain import UserId

REPORTER = UserId.new()


def _report(text: str = "The picture", *, about: UserId | None = None) -> Report:
    return Report(
        id=uuid4(),
        reporter_id=REPORTER,
        reported_id=about or UserId.new(),
        text=text,
        created_at=datetime(2026, 12, 26, tzinfo=UTC),
    )


def test_a_report_says_what_is_wrong() -> None:
    assert _report("a" * MAX_REPORT_LENGTH).text == "a" * MAX_REPORT_LENGTH


@pytest.mark.parametrize("text", ["", "  ", "a" * (MAX_REPORT_LENGTH + 1), "\x00"])
def test_a_report_needs_a_text(text: str) -> None:
    with pytest.raises(InvalidReportError):
        _report(text)


def test_nobody_reports_themself() -> None:
    with pytest.raises(InvalidReportError):
        _report(about=REPORTER)
