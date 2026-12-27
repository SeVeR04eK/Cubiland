from src.modules.community.application.unit_of_work import CommunityUnitOfWork
from src.modules.community.domain import FASTEST_COUNTED_MS, Board, Standing
from src.modules.progression.domain import (
    ACHIEVEMENTS,
    AchievementAwardRepository,
)
from src.modules.solving.domain import Puzzle, SolveResultRepository
from src.modules.statistics.domain import (
    MAX_SOLVES_FOR_TIMES,
    Metric,
    MetricCalculator,
)
from src.shared.domain import UserId

_STARS = {rule.achievement: rule.stars for rule in ACHIEVEMENTS}
_BOARDS = {
    Metric.SINGLE: Board.SINGLE,
    Metric.AO5: Board.AO5,
    Metric.AO12: Board.AO12,
    Metric.AO100: Board.AO100,
}


class StandingCalculator:
    """Finds the best results of a user in what other modules have stored."""

    def __init__(
        self, results: SolveResultRepository, awards: AchievementAwardRepository
    ) -> None:
        self._results = results
        self._awards = awards

    async def renew(self, work: CommunityUnitOfWork, user_id: UserId) -> None:
        """Store them in place of the ones from before."""
        calculator = MetricCalculator(_BOARDS)
        async for part in self._results.newest_times(
            user_id, Puzzle.CUBE_3, limit=MAX_SOLVES_FOR_TIMES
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
