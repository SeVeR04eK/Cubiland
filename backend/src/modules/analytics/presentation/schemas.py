from datetime import date
from typing import Annotated, Self

from pydantic import BaseModel, Field, StringConstraints

from src.modules.analytics.application.visit_report_service import VisitReport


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


class DayVisitsResponse(BaseModel):
    day: date
    visitors: int = Field(
        description="Someone who comes on two days is counted on both."
    )
    views: int


class NamedCountResponse(BaseModel):
    name: str
    count: int


class VisitReportResponse(BaseModel):
    """What happened on the last days; the newest day and the highest counts first."""

    days: list[DayVisitsResponse]
    pages: list[NamedCountResponse] = Field(
        description="Paths as in `POST /page-views`."
    )
    referrers: list[NamedCountResponse] = Field(
        description="The hosts of the sites from which people came."
    )

    @classmethod
    def from_report(cls, report: VisitReport) -> Self:
        def named(counts: list[tuple[str, int]]) -> list[NamedCountResponse]:
            return [NamedCountResponse(name=name, count=n) for name, n in counts]

        return cls(
            days=[
                DayVisitsResponse(
                    day=item.day, visitors=item.visitors, views=item.views
                )
                for item in report.days
            ],
            pages=named(report.pages),
            referrers=named(report.referrers),
        )
