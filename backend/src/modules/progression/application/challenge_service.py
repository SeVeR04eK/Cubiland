from collections.abc import Awaitable, Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime
from typing import Protocol

from src.modules.algorithms.domain import AlgorithmAttemptRepository
from src.modules.practice.domain import DrillResultRepository
from src.modules.progression.application.unit_of_work import ProgressionUnitOfWork
from src.modules.progression.domain import (
    CHALLENGE_TARGETS,
    FIRST_WEEK,
    Challenge,
    ChallengeKind,
    CompletedChallenge,
    challenges_of,
    free_challenges_of,
)
from src.modules.solving.domain import SolveResultRepository
from src.shared.clock import Clock
from src.shared.domain import UserId, WeekCount, start_of, week_of


@dataclass(frozen=True, slots=True, kw_only=True)
class ChallengeStatus:
    challenge: Challenge
    current: int
    # None while it is not completed.
    completed_at: datetime | None
    # Whether it needs Premium, which the user does not have.
    is_locked: bool


@dataclass(frozen=True, slots=True, kw_only=True)
class OwnChallenges:
    week: date
    challenges: list[ChallengeStatus]
    # Of all weeks together.
    completed_count: int


type Weeks = Mapping[tuple[ChallengeKind, date], WeekCount]


class _CountByWeek(Protocol):
    def __call__(
        self, user_id: UserId, *, since: datetime, numbers: Sequence[int]
    ) -> Awaitable[list[WeekCount]]: ...


class WeekReader:
    """Counts what a user has done each week, from the modules that know it."""

    def __init__(
        self,
        *,
        solves: SolveResultRepository,
        attempts: AlgorithmAttemptRepository,
        drills: DrillResultRepository,
    ) -> None:
        self._counts: Mapping[ChallengeKind, _CountByWeek] = {
            ChallengeKind.SOLVES: solves.count_by_week,
            ChallengeKind.SOLVE_DAYS: solves.count_days_by_week,
            ChallengeKind.ALGORITHMS: attempts.count_by_week,
            ChallengeKind.CASES: attempts.count_cases_by_week,
            ChallengeKind.DRILLS: drills.count_by_week,
        }

    async def read(self, user_id: UserId, *, since: date) -> Weeks:
        return {
            (kind, count.week): count
            for kind, count_by_week in self._counts.items()
            for count in await count_by_week(
                user_id, since=start_of(since), numbers=CHALLENGE_TARGETS[kind]
            )
        }


class AllChallenges(Protocol):
    async def since(self, user_id: UserId) -> date | None:
        """The first week of which the user has all challenges.

        None for someone who has only the free ones.
        """
        ...


class ChallengeService:
    """Use cases for the authenticated user's own challenges.

    Callers pass the ``UserId`` they authenticated. As with the achievements,
    what is completed follows from what other modules have stored, and is stored
    whenever someone asks for it. Weeks that are over are therefore looked at
    again: the user may not have been here since.
    """

    def __init__(
        self,
        weeks: WeekReader,
        unit_of_work: ProgressionUnitOfWork,
        clock: Clock,
        all_challenges: AllChallenges,
    ) -> None:
        self._weeks = weeks
        self._unit_of_work = unit_of_work
        self._clock = clock
        self._all_challenges = all_challenges

    async def get_own(self, user_id: UserId) -> OwnChallenges:
        this_week = week_of(self._clock.now())
        all_since = await self._all_challenges.since(user_id)
        completed, weeks = await self._complete(user_id, this_week, all_since)
        completed_at = {
            item.kind: item.completed_at for item in completed if item.week == this_week
        }
        return OwnChallenges(
            week=this_week,
            challenges=[
                ChallengeStatus(
                    challenge=challenge,
                    current=count.count
                    if (count := weeks.get((challenge.kind, this_week)))
                    else 0,
                    completed_at=completed_at.get(challenge.kind),
                    is_locked=challenge.kind not in completed_at
                    and challenge not in _open_challenges(this_week, all_since),
                )
                for challenge in challenges_of(this_week)
            ],
            completed_count=len(completed),
        )

    async def list_completed(self, user_id: UserId) -> list[CompletedChallenge]:
        completed, _ = await self._complete(
            user_id,
            week_of(self._clock.now()),
            await self._all_challenges.since(user_id),
        )
        return completed

    async def _complete(
        self, user_id: UserId, this_week: date, all_since: date | None
    ) -> tuple[list[CompletedChallenge], Weeks]:
        """Store what is completed by now, and return all of it."""
        async with self._unit_of_work.transaction() as work:
            weeks = await self._weeks.read(user_id, since=FIRST_WEEK)
            stored = await work.challenges.list_of(user_id)
            known = {(item.kind, item.week) for item in stored}
            new = [
                CompletedChallenge(
                    user_id=user_id,
                    week=week,
                    kind=kind,
                    completed_at=completed_at,
                )
                for (kind, week), count in weeks.items()
                # The clock of a device can be ahead.
                if week <= this_week and (kind, week) not in known
                for challenge in _open_challenges(week, all_since)
                if challenge.kind is kind
                and (completed_at := count.reached_at.get(challenge.target))
            ]
            if new:
                await work.challenges.add(new)
        return [*stored, *new], weeks


def _open_challenges(week: date, all_since: date | None) -> tuple[Challenge, ...]:
    if all_since is not None and week >= all_since:
        return challenges_of(week)
    return free_challenges_of(week)
