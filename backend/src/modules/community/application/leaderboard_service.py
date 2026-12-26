from dataclasses import dataclass

from src.modules.community.application.unit_of_work import CommunityUnitOfWork
from src.modules.community.domain import (
    FASTEST_COUNTED_MS,
    Board,
    Place,
    Standing,
)
from src.modules.progression.domain import (
    ACHIEVEMENTS,
    AchievementAwardRepository,
)
from src.modules.solving.domain import SolveResultRepository
from src.modules.statistics.domain import (
    MAX_SOLVES_FOR_TIMES,
    Metric,
    MetricCalculator,
)
from src.modules.user_profiles.domain import UserProfile
from src.shared.domain import UserId

# As many as one reads. Who comes later sees their own place.
MAX_PLACES = 100
_STARS = {rule.achievement: rule.stars for rule in ACHIEVEMENTS}
_BOARDS = {
    Metric.SINGLE: Board.SINGLE,
    Metric.AO5: Board.AO5,
    Metric.AO12: Board.AO12,
    Metric.AO100: Board.AO100,
}


@dataclass(frozen=True, slots=True, kw_only=True)
class RankedPerson:
    place: Place
    person: UserProfile


@dataclass(frozen=True, slots=True, kw_only=True)
class OwnPlace:
    """``place`` is None as long as there is nothing to rank, or nobody may see it."""

    is_visible: bool
    place: Place | None


class LeaderboardService:
    """Ranks the users who let others see their profile.

    To find the best results takes all solves of a user, so they are stored. A
    task renews them for everyone, and looking at a board one's own at once.
    """

    def __init__(
        self,
        unit_of_work: CommunityUnitOfWork,
        results: SolveResultRepository,
        awards: AchievementAwardRepository,
    ) -> None:
        self._unit_of_work = unit_of_work
        self._results = results
        self._awards = awards

    async def list_top(self, board: Board) -> list[RankedPerson]:
        async with self._unit_of_work.transaction() as work:
            places = await work.standings.list_top(board, MAX_PLACES)
            people = {
                profile.user_id: profile
                for profile in await work.profiles.list_by_user_ids(
                    [place.standing.user_id for place in places]
                )
            }
        return [
            RankedPerson(place=place, person=person)
            for place in places
            # The profile can have been deleted or hidden between both queries.
            if (person := people.get(place.standing.user_id)) and person.is_visible
        ]

    async def get_own_place(self, user_id: UserId, board: Board) -> OwnPlace:
        async with self._unit_of_work.transaction() as work:
            profile = await work.profiles.get_by_user_id(user_id)
            if profile is None or not profile.is_visible:
                return OwnPlace(is_visible=False, place=None)
            await self._renew(work, user_id)
            place = await work.standings.get_place(user_id, board)
            return OwnPlace(is_visible=True, place=place)

    async def renew_all(self) -> int:
        """Renew the standings of everyone, and return how many users have some."""
        async with self._unit_of_work.transaction() as work:
            await work.standings.delete_of_others()
            competitors = await work.standings.list_competitors()
        for user_id in competitors:
            # Each on its own, so that none waits for all the others.
            async with self._unit_of_work.transaction() as work:
                profile = await work.profiles.get_by_user_id(user_id)
                # The account can have been deleted since the list was read.
                if profile is not None:
                    await self._renew(work, user_id)
        return len(competitors)

    async def _renew(self, work: CommunityUnitOfWork, user_id: UserId) -> None:
        calculator = MetricCalculator(_BOARDS)
        async for part in self._results.newest_times(
            user_id, None, limit=MAX_SOLVES_FOR_TIMES
        ):
            calculator.add(
                part.session_id,
                [
                    time_ms
                    for time_ms in part.times_ms
                    if time_ms is None or time_ms >= FASTEST_COUNTED_MS
                ],
            )
        standings = [
            Standing(
                user_id=user_id, board=_BOARDS[item.metric], value=item.best.time_ms
            )
            for item in calculator.results()
            if item.best is not None and item.best.time_ms is not None
        ]
        awards = await self._awards.list_for_user(user_id)
        if stars := sum(_STARS[award.achievement] for award in awards):
            standings.append(Standing(user_id=user_id, board=Board.STARS, value=stars))
        await work.standings.replace(user_id, standings)
