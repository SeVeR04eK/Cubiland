#!/usr/bin/env python
"""Load the course content files into the database, or only check them.

Safe to run again: rows are matched by the ids in the files, unchanged content
is skipped and content removed from the files is archived, never deleted. Courses
that were changed in the admin panel are left as they are.
"""

import argparse
import asyncio
import sys
from collections.abc import Sequence
from pathlib import Path
from uuid import UUID

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from src.composition.content_management import build_course_import_service
from src.core.paths import COURSE_CONTENT_ROOT
from src.infrastructure.database.engine import SessionFactory, engine
from src.modules.content_management.application.course_content import (
    AuthoredCourse,
    find_problems,
)
from src.modules.content_management.application.exceptions import (
    InvalidCourseFilesError,
)
from src.modules.content_management.infrastructure.yaml_courses import load_courses
from src.shared.clock import SystemClock


def _load_valid_courses(root: Path) -> list[AuthoredCourse]:
    courses = load_courses(root)
    problems = find_problems(courses)
    if problems:
        raise InvalidCourseFilesError(problems)
    return courses


async def _import(courses: Sequence[AuthoredCourse], reset: Sequence[UUID]) -> None:
    try:
        async with SessionFactory() as session:
            report = await build_course_import_service(
                session, SystemClock()
            ).import_courses(courses, reset=reset)
    finally:
        await engine.dispose()

    for action, names in (
        ("Created", report.created),
        ("Updated", report.updated),
        ("Archived", report.archived),
        ("Left alone, because the admin panel has it:", report.kept),
    ):
        for name in names:
            print(f"{action} {name}")
    print(
        f"Import finished: {len(report.created)} created, "
        f"{len(report.updated)} updated, {len(report.archived)} archived, "
        f"{report.unchanged} unchanged."
    )


def main(arguments: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check",
        action="store_true",
        help="validate the files without connecting to the database",
    )
    parser.add_argument(
        "--reset",
        action="append",
        default=[],
        type=UUID,
        metavar="COURSE_ID",
        help="take this course from the files again and drop its changes in the panel",
    )
    options = parser.parse_args(arguments)

    try:
        courses = _load_valid_courses(COURSE_CONTENT_ROOT)
        if not options.check:
            asyncio.run(_import(courses, options.reset))
            return 0
    except InvalidCourseFilesError as error:
        for problem in error.problems:
            print(f"ERROR: {problem}", file=sys.stderr)
        print("Nothing was imported.", file=sys.stderr)
        return 1

    print(f"{len(courses)} course(s) checked, no problems found.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
