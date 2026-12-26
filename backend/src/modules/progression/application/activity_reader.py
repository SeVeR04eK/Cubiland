from collections.abc import Iterable
from datetime import datetime
from uuid import UUID

from src.modules.algorithms.domain import (
    OLL_CASE_IDS,
    PLL_CASE_IDS,
    AlgorithmAttemptRepository,
    CaseRecord,
)
from src.modules.learning.domain import (
    PublishedCourseRepository,
    UserLessonProgressRepository,
)
from src.modules.practice.domain import Drill, DrillResultRepository
from src.modules.progression.domain import (
    SOLVE_COUNTS,
    SOLVE_LIMITS_MS,
    Activity,
    CaseSet,
    CourseActivity,
)
from src.modules.solving.domain import SolveResultRepository
from src.shared.domain import UserId

# From content/courses/beginner-3x3x3/course.yaml.
BEGINNER_COURSE_ID = UUID("27bae468-cb26-4ba9-ade5-fdb35b84b733")


class ActivityReader:
    """Collects what a user has done from the modules that know it."""

    def __init__(
        self,
        *,
        solves: SolveResultRepository,
        courses: PublishedCourseRepository,
        progress: UserLessonProgressRepository,
        drills: DrillResultRepository,
        attempts: AlgorithmAttemptRepository,
    ) -> None:
        self._solves = solves
        self._courses = courses
        self._progress = progress
        self._drills = drills
        self._attempts = attempts

    async def read(self, user_id: UserId) -> Activity:
        solves = await self._solves.find_milestones(
            user_id, counts=SOLVE_COUNTS, limits_ms=SOLVE_LIMITS_MS
        )
        named = await self._drills.get_best(user_id, Drill.NAME_THE_CASE)
        records = await self._attempts.list_records(user_id)
        return Activity(
            solve_count=solves.solve_count,
            best_solve_ms=solves.best_ms,
            solves_reached_at=solves.reached_at,
            times_beaten_at=solves.beaten_at,
            beginner_course=await self._read_course(user_id, BEGINNER_COURSE_ID),
            named_cases=(named.success_count or 0) if named else 0,
            named_cases_at=named.finished_at if named else None,
            cases_timed_at={
                CaseSet.PLL: _first_times(records, PLL_CASE_IDS),
                CaseSet.OLL: _first_times(records, OLL_CASE_IDS),
            },
        )

    async def _read_course(self, user_id: UserId, course_id: UUID) -> CourseActivity:
        lesson_ids = await self._courses.list_lesson_ids(course_id)
        progress = await self._progress.list_for_lessons(user_id, lesson_ids)
        completed_at = (item.completed_at for item in progress)
        return CourseActivity(
            lesson_count=len(lesson_ids),
            completed_at=sorted(time for time in completed_at if time is not None),
        )


def _first_times(
    records: Iterable[CaseRecord], case_ids: frozenset[str]
) -> list[datetime]:
    return sorted(
        record.first_performed_at for record in records if record.case_id in case_ids
    )
