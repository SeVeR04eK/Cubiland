#!/usr/bin/env python
"""Show how many people visited the site, which pages they opened, and where from.

usage: python scripts/show_visits.py [DAYS]      30 days without an argument
"""

import asyncio
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

from dotenv import load_dotenv

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from src.core.paths import PROJECT_ROOT

SHOWN_NAMES = 20


async def main(days: int) -> None:
    load_dotenv(PROJECT_ROOT / ".env")

    from src.composition.analytics import open_visit_reports

    today = datetime.now(UTC).date()
    async with open_visit_reports() as reports:
        # The last hour is not stored yet.
        await reports.save(today)
        report = await reports.report(today - timedelta(days=days - 1), today)

    print(f"{'Day':<12}{'Visitors':>10}{'Pages':>10}")
    for day in report.days:
        print(f"{day.day!s:<12}{day.visitors:>10}{day.views:>10}")
    for title, counts in (("Page", report.pages), ("Came from", report.referrers)):
        print(f"\n{title:<62}{'Times':>10}")
        for name, count in counts[:SHOWN_NAMES]:
            print(f"{name:<62}{count:>10}")


if __name__ == "__main__":
    asyncio.run(main(int(sys.argv[1]) if len(sys.argv) > 1 else 30))
