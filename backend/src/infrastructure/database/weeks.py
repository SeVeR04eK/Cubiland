from collections.abc import Sequence
from datetime import datetime

from sqlalchemy import ColumnElement, Date, Subquery, cast, func, select
from sqlalchemy.dialects.postgresql import aggregate_order_by, array
from sqlalchemy.ext.asyncio import AsyncSession

from src.shared.domain import WeekCount


def week_in_sql(moment: ColumnElement[datetime]) -> ColumnElement[datetime]:
    """The beginning of the week, as ``week_of`` understands it."""
    return func.date_trunc("week", moment, "UTC")


async def count_by_week(
    session: AsyncSession, moments: Subquery, numbers: Sequence[int]
) -> list[WeekCount]:
    """Count the rows of ``moments``, and find when each number was reached.

    ``moments`` has the column ``moment``.
    """
    moment = moments.c.moment
    weeks = select(moment, week_in_sql(moment).label("week")).subquery()
    in_order = func.array_agg(aggregate_order_by(weeks.c.moment, weeks.c.moment))
    # An array has NULL where it has no element.
    times = array([in_order[number] for number in numbers])
    rows = await session.execute(
        select(
            cast(func.timezone("UTC", weeks.c.week), Date).label("monday"),
            func.count().label("total"),
            times.label("times"),
        )
        .group_by(weeks.c.week)
        .order_by(weeks.c.week)
    )
    return [
        WeekCount(
            week=row.monday,
            count=row.total,
            reached_at={
                number: time
                for number, time in zip(numbers, row.times, strict=True)
                if time is not None
            },
        )
        for row in rows
    ]
