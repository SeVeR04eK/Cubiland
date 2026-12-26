from dataclasses import dataclass
from datetime import date, timedelta
from random import Random

from src.modules.community.application.exceptions import (
    CompetitionNotFoundError,
    CompetitionOverError,
    SolveOutOfOrderError,
)
from src.modules.community.application.unit_of_work import CommunityUnitOfWork
from src.modules.community.domain import (
    COMPETITION_SOLVES,
    FIRST_COMPETITION,
    CompetitionEntry,
    CompetitionSolve,
    CubeState,
    PlacedEntry,
    draw_competition,
)
from src.modules.user_profiles.domain import UserProfile
from src.shared.clock import Clock
from src.shared.domain import UserId, week_of

MAX_PLACES = 100
_WEEK = timedelta(weeks=1)


@dataclass(frozen=True, slots=True, kw_only=True)
class PlacedPerson:
    result: PlacedEntry
    person: UserProfile


@dataclass(frozen=True, slots=True, kw_only=True)
class CompetitionResults:
    week: date
    is_running: bool
    results: list[PlacedPerson]


@dataclass(frozen=True, slots=True, kw_only=True)
class OwnCompetition:
    entry: CompetitionEntry
    # The cube to solve now. None once all are solved.
    next_cube: CubeState | None
    # Only users with a visible profile get a place.
    is_visible: bool
    place: int | None


class CompetitionService:
    """The weekly competition: five cubes, the same for everyone.

    They are drawn when the first user asks for them, so nobody can know them
    before the week begins, and users see each one only after the one before.
    """

    def __init__(
        self, unit_of_work: CommunityUnitOfWork, clock: Clock, random: Random
    ) -> None:
        self._unit_of_work = unit_of_work
        self._clock = clock
        self._random = random

    async def list_results(self, week: date | None) -> CompetitionResults:
        this_week = self._this_week()
        week = week or this_week
        if week.weekday() != 0 or not FIRST_COMPETITION <= week <= this_week:
            raise CompetitionNotFoundError()
        async with self._unit_of_work.transaction() as work:
            placed = await work.competitions.list_top(week, MAX_PLACES)
            people = {
                profile.user_id: profile
                for profile in await work.profiles.list_by_user_ids(
                    [result.entry.user_id for result in placed]
                )
            }
        return CompetitionResults(
            week=week,
            is_running=week == this_week,
            results=[
                PlacedPerson(result=result, person=person)
                for result in placed
                # The profile can have been deleted or hidden between both queries.
                if (person := people.get(result.entry.user_id)) and person.is_visible
            ],
        )

    async def get_own(self, user_id: UserId) -> OwnCompetition:
        week = self._this_week()
        async with self._unit_of_work.transaction() as work:
            entry = await work.competitions.get_entry(user_id, week)
            return await self._own(work, entry)

    async def add_solve(
        self, user_id: UserId, *, week: date, number: int, solve: CompetitionSolve
    ) -> OwnCompetition:
        """Save the solve with this number, which begins with 1.

        Sending the same one again changes nothing.
        """
        if week != self._this_week():
            raise CompetitionOverError()
        async with self._unit_of_work.transaction() as work:
            entry = await work.competitions.get_entry_for_update(user_id, week)
            if entry.solves[number - 1 : number] != (solve,):
                if number != len(entry.solves) + 1 or entry.finished_at:
                    raise SolveOutOfOrderError()
                entry = entry.with_solve(solve, self._clock.now())
                await work.competitions.update_entry(entry)
            return await self._own(work, entry)

    def _this_week(self) -> date:
        return week_of(self._clock.now())

    async def _own(
        self, work: CommunityUnitOfWork, entry: CompetitionEntry
    ) -> OwnCompetition:
        profile = await work.profiles.get_by_user_id(entry.user_id)
        done = len(entry.solves)
        return OwnCompetition(
            entry=entry,
            next_cube=(await self._cubes(work, entry.week))[done]
            if done < COMPETITION_SOLVES
            else None,
            is_visible=profile is not None and profile.is_visible,
            place=await work.competitions.get_place(entry.user_id, entry.week),
        )

    async def _cubes(
        self, work: CommunityUnitOfWork, week: date
    ) -> tuple[CubeState, ...]:
        competition = await work.competitions.get(week)
        if competition is None:
            await work.competitions.add(draw_competition(week, self._random))
            # Another user can have been faster.
            competition = await work.competitions.get(week)
        assert competition is not None
        return competition.cubes
