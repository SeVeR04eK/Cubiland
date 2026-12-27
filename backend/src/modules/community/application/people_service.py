from dataclasses import dataclass
from uuid import uuid4

from src.modules.community.application.exceptions import PersonNotFoundError
from src.modules.community.application.unit_of_work import CommunityUnitOfWork
from src.modules.community.domain import Report
from src.modules.progression.domain import (
    ACHIEVEMENTS,
    AchievementAward,
    AchievementAwardRepository,
    level_at,
)
from src.modules.solving.domain import Puzzle, SolveResultRepository
from src.modules.statistics.domain import (
    MAX_SOLVES_FOR_TIMES,
    Metric,
    MetricCalculator,
)
from src.modules.user_profiles.domain import (
    InvalidUsernameError,
    Username,
    UserProfile,
)
from src.shared.clock import Clock
from src.shared.domain import UserId

_STARS = {rule.achievement: rule.stars for rule in ACHIEVEMENTS}


@dataclass(frozen=True, slots=True, kw_only=True)
class BestTime:
    metric: Metric
    time_ms: int


@dataclass(frozen=True, slots=True, kw_only=True)
class PublicProfile:
    """What others see of a user, and nothing else."""

    profile: UserProfile
    solve_count: int
    # Only those that there are enough solves for.
    best_times: list[BestTime]
    stars: int
    level: int
    # In the order in which they were earned.
    awards: list[AchievementAward]


class PeopleService:
    """The profiles that users show to others."""

    def __init__(
        self,
        unit_of_work: CommunityUnitOfWork,
        results: SolveResultRepository,
        awards: AchievementAwardRepository,
        clock: Clock,
    ) -> None:
        self._unit_of_work = unit_of_work
        self._results = results
        self._awards = awards
        self._clock = clock

    async def get(self, username: str, viewer_id: UserId | None) -> PublicProfile:
        async with self._unit_of_work.transaction() as work:
            return await self._describe(await find_person(work, username, viewer_id))

    async def get_own(self, user_id: UserId) -> PublicProfile:
        """The same for the user themself, also when nobody else sees it."""
        async with self._unit_of_work.transaction() as work:
            profile = await work.profiles.get_by_user_id(user_id)
            if profile is None:
                raise PersonNotFoundError()
            return await self._describe(profile)

    async def report(self, reporter_id: UserId, username: str, text: str) -> None:
        """Tell the administrators about a profile.

        Raises ``PersonNotFoundError`` or ``InvalidReportError``.
        """
        async with self._unit_of_work.transaction() as work:
            person = await find_person(work, username, reporter_id)
            await work.reports.put(
                Report(
                    id=uuid4(),
                    reporter_id=reporter_id,
                    reported_id=person.user_id,
                    text=text,
                    created_at=self._clock.now(),
                )
            )

    async def _describe(self, profile: UserProfile) -> PublicProfile:
        calculator = MetricCalculator()
        async for part in self._results.newest_times(
            profile.user_id, Puzzle.CUBE_3, limit=MAX_SOLVES_FOR_TIMES
        ):
            calculator.add(part.session_id, part.times_ms)
        awards = await self._awards.list_for_user(profile.user_id)
        stars = sum(_STARS[award.achievement] for award in awards)
        return PublicProfile(
            profile=profile,
            solve_count=calculator.solve_count,
            best_times=[
                BestTime(metric=item.metric, time_ms=item.best.time_ms)
                for item in calculator.results()
                if item.best is not None and item.best.time_ms is not None
            ],
            stars=stars,
            level=level_at(stars).number,
            awards=awards,
        )


async def find_person(
    work: CommunityUnitOfWork, username: str, viewer_id: UserId | None
) -> UserProfile:
    """The profile that this user sees, or ``PersonNotFoundError``.

    Everyone sees a visible one. A private one is seen by those whom its owner
    has added as friends. ``viewer_id`` is None for a visitor.
    """
    try:
        profile = await work.profiles.get_by_username(Username(username))
    except InvalidUsernameError:
        raise PersonNotFoundError() from None
    if profile is None or not await _is_seen(work, profile, viewer_id):
        raise PersonNotFoundError()
    return profile


async def _is_seen(
    work: CommunityUnitOfWork, profile: UserProfile, viewer_id: UserId | None
) -> bool:
    if profile.is_visible:
        return True
    if viewer_id is None or profile.hidden_at is not None:
        return False
    return await work.friends.has_added(profile.user_id, viewer_id)
