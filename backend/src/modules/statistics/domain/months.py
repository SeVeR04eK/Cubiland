from datetime import datetime, tzinfo


def month_starts(now: datetime, time_zone: tzinfo, count: int) -> list[datetime]:
    """Return when each of the last ``count`` months began, oldest first.

    The last one is the month of ``now``. ``time_zone`` decides where one ends.
    """
    today = now.astimezone(time_zone)
    this_month = today.year * 12 + today.month - 1
    return [
        datetime(month // 12, month % 12 + 1, 1, tzinfo=time_zone)
        for month in range(this_month - count + 1, this_month + 1)
    ]
