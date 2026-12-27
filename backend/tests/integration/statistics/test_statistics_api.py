"""The statistics endpoints against PostgreSQL."""

from collections.abc import AsyncIterator, Sequence
from datetime import UTC, datetime, timedelta, tzinfo
from typing import Any
from uuid import UUID, uuid4

import httpx2
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.rate_limiting import limiter
from src.infrastructure.database.session import get_session
from src.main import api_app
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.models import UserModel
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
)
from src.modules.solving.infrastructure import repositories
from src.modules.solving.infrastructure.models import SolveModel, SolveSessionModel
from src.modules.statistics.application import statistics_service
from src.shared.domain import UserId

type Sessions = async_sessionmaker[AsyncSession]
# A measured time, or one with its penalty.
type Attempt = int | tuple[int, str]
# The ends of its steps, and how long the solve was.
type Steps = tuple[list[int], int]

pytestmark = pytest.mark.anyio

NOW = datetime(2026, 12, 23, 12, tzinfo=UTC)
DNF: Attempt = (10_000, "DNF")
EMPTY_OVERVIEW = {
    "solve_count": 0,
    "dnf_count": 0,
    "total_ms": 0,
    "personal_best": None,
    "mean_ms": None,
}


class Api(httpx2.AsyncClient):
    """Client whose requests are authenticated as ``user``."""

    user: UserId
    other_user: UserId
    sessions: Sessions

    async def add_session(
        self, user: UserId | None = None, puzzle: str = "CUBE_3"
    ) -> UUID:
        session_id = uuid4()
        async with self.sessions.begin() as database:
            database.add(
                SolveSessionModel(
                    id=session_id,
                    user_id=(user or self.user).value,
                    name="Session",
                    puzzle=puzzle,
                    created_at=NOW,
                    updated_at=NOW,
                )
            )
        return session_id

    async def add_solves(
        self,
        session_id: UUID,
        attempts: Sequence[Attempt],
        *,
        user: UserId | None = None,
        start: datetime = NOW,
        step: timedelta = timedelta(minutes=1),
        ids: Sequence[UUID] | None = None,
    ) -> list[UUID]:
        """Store solves, oldest first, and return their ids."""
        ids = ids or [uuid4() for _ in attempts]
        async with self.sessions.begin() as database:
            for number, (solve_id, attempt) in enumerate(
                zip(ids, attempts, strict=True)
            ):
                duration_ms, penalty = (
                    attempt if isinstance(attempt, tuple) else (attempt, "NONE")
                )
                database.add(
                    SolveModel(
                        id=solve_id,
                        user_id=(user or self.user).value,
                        session_id=session_id,
                        duration_ms=duration_ms,
                        penalty=penalty,
                        scramble=None,
                        solved_at=start + number * step,
                        created_at=NOW,
                        updated_at=NOW,
                    )
                )
        return list(ids)

    async def statistics(
        self, name: str, session_id: UUID | None = None, **query: str
    ) -> Any:
        if session_id is not None:
            query["session_id"] = str(session_id)
        response = await self.get(f"/api/v1/statistics/{name}", params=query)
        assert response.status_code == 200, response.text
        return response.json()

    async def metric(self, name: str, session_id: UUID | None = None) -> Any:
        times = await self.statistics("times", session_id)
        return next(item for item in times["metrics"] if item["metric"] == name)


@pytest.fixture
async def api(isolated_session_factory: Sessions) -> AsyncIterator[Api]:
    async def session() -> AsyncIterator[AsyncSession]:
        async with isolated_session_factory() as opened:
            # As in production, authentication has already read through the
            # session, and ended the transaction of its reads.
            await opened.execute(select(1))
            await opened.rollback()
            yield opened

    transport = httpx2.ASGITransport(app=api_app)
    async with Api(transport=transport, base_url="http://test") as client:
        client.user, client.other_user = UserId.new(), UserId.new()
        client.sessions = isolated_session_factory
        async with isolated_session_factory.begin() as setup:
            setup.add_all(
                UserModel(
                    id=user.value,
                    email=f"{user}@example.test",
                    password_hash="hash",
                    is_active=True,
                    is_verified=True,
                    created_at=NOW,
                    updated_at=NOW,
                )
                for user in (client.user, client.other_user)
            )
        api_app.dependency_overrides[get_session] = session
        api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=client.user, roles=(Role.USER,), session_id=uuid4()
        )
        limiter.reset()
        try:
            yield client
        finally:
            limiter.reset()
            api_app.dependency_overrides.clear()


def _time(time_ms: int) -> dict[str, Any]:
    return {"is_dnf": False, "time_ms": time_ms}


def _result(best: dict[str, Any] | None) -> dict[str, Any] | None:
    """The time of a best result, without its solves."""
    return best and {name: best[name] for name in ("is_dnf", "time_ms")}


async def test_overview_applies_the_penalties(api: Api) -> None:
    session = await api.add_session()
    ids = await api.add_solves(
        session, [(9_000, "PLUS_TWO"), 10_500, (1_000, "DNF"), 12_001]
    )

    assert await api.statistics("overview") == {
        "solve_count": 4,
        "dnf_count": 1,
        "total_ms": 33_501,
        # 9.000 + 2 s is slower, and the DNF does not count.
        "personal_best": {
            "solve_id": str(ids[1]),
            "time_ms": 10_500,
            "solved_at": "2026-12-23T12:01:00Z",
        },
        # (11 000 + 10 500 + 12 001) / 3 = 11 167
        "mean_ms": 11_167,
    }


async def test_a_solve_with_a_penalty_can_be_the_personal_best(api: Api) -> None:
    session = await api.add_session()
    ids = await api.add_solves(session, [12_000, (9_000, "PLUS_TWO")])

    best = (await api.statistics("overview"))["personal_best"]

    assert (best["solve_id"], best["time_ms"]) == (str(ids[1]), 11_000)


async def test_the_earliest_of_equally_fast_solves_is_the_personal_best(
    api: Api,
) -> None:
    session = await api.add_session()
    ids = await api.add_solves(session, [11_000, (8_000, "PLUS_TWO"), 10_000])

    best = (await api.statistics("overview"))["personal_best"]

    assert best["solve_id"] == str(ids[1])


async def test_without_solves_nothing_has_a_value(api: Api) -> None:
    assert await api.statistics("overview") == EMPTY_OVERVIEW
    times = await api.statistics("times")
    assert (times["solve_count"], times["mean_ms"]) == (0, None)
    assert [item["metric"] for item in times["metrics"]] == [
        "SINGLE",
        "MO3",
        "AO5",
        "AO12",
        "AO25",
        "AO50",
        "AO100",
    ]
    assert all(
        item["current"] is None and item["best"] is None for item in times["metrics"]
    )
    assert await api.statistics("trends") == {"points": []}


async def test_only_dnfs_have_no_personal_best_and_no_mean(api: Api) -> None:
    session = await api.add_session()
    await api.add_solves(session, [DNF, DNF])

    assert await api.statistics("overview") == EMPTY_OVERVIEW | {
        "solve_count": 2,
        "dnf_count": 2,
        "total_ms": 0,
    }
    dnf = {"is_dnf": True, "time_ms": None}
    single = await api.metric("SINGLE")
    assert single["current"] == _result(single["best"]) == dnf
    [first, _second] = (await api.statistics("trends"))["points"]
    assert (first["dnf_count"], first["mean_ms"], first["best_ms"]) == (1, None, None)


async def test_times_show_current_and_best_averages(api: Api) -> None:
    session = await api.add_session()
    await api.add_solves(
        session, [10_000, 11_000, 12_000, (13_000, "PLUS_TWO"), 20_000, DNF]
    )

    def best(time_ms: int, last_minute: int) -> Any:
        return {
            **_time(time_ms),
            "session_id": str(session),
            "first_solved_at": "2026-12-23T12:00:00Z",
            "last_solved_at": f"2026-12-23T12:0{last_minute}:00Z",
        }

    times = await api.statistics("times", session)

    assert times["solve_count"] == 6
    assert times["mean_ms"] == 13_600
    assert times["metrics"][:4] == [
        {
            "metric": "SINGLE",
            "current": {"is_dnf": True, "time_ms": None},
            "best": best(10_000, 0),
        },
        {
            "metric": "MO3",
            "current": {"is_dnf": True, "time_ms": None},
            "best": best(11_000, 2),
        },
        # Newest: 12, 15 and 20 of 11, 12, 15, 20, DNF. Before: 11, 12, 15.
        {"metric": "AO5", "current": _time(15_667), "best": best(12_667, 4)},
        {"metric": "AO12", "current": None, "best": None},
    ]


async def test_times_are_counted_in_ranges(api: Api) -> None:
    session, other = await api.add_session(), await api.add_session()
    await api.add_solves(session, [10_000, 11_900, (10_100, "PLUS_TWO"), DNF, 16_000])
    await api.add_solves(other, [12_000])
    empty = await api.add_session()

    assert (await api.statistics("times", session))["distribution"] == {
        "step_ms": 1_000,
        "ranges": [
            {"from_ms": from_ms, "to_ms": from_ms + 1_000, "solve_count": count}
            for from_ms, count in zip(
                range(10_000, 17_000, 1_000), (1, 1, 1, 0, 0, 0, 1), strict=True
            )
        ],
    }
    ranges = (await api.statistics("times"))["distribution"]["ranges"]
    assert [item["solve_count"] for item in ranges] == [1, 1, 2, 0, 0, 0, 1]
    assert (await api.statistics("times", empty))["distribution"] is None


async def test_changed_and_deleted_solves_count_at_once(api: Api) -> None:
    session = await api.add_session()
    ids = await api.add_solves(session, [10_000, 11_000, 12_000, 13_000])

    changed = await api.patch(f"/api/v1/solves/{ids[0]}", json={"penalty": "DNF"})
    assert changed.status_code == 200
    assert (await api.statistics("overview"))["personal_best"]["time_ms"] == 11_000
    assert _result((await api.metric("MO3"))["best"]) == _time(12_000)

    assert (await api.delete(f"/api/v1/solves/{ids[3]}")).status_code == 204
    assert (await api.metric("SINGLE"))["current"] == _time(12_000)
    assert (await api.metric("MO3"))["best"]["is_dnf"] is True
    assert len((await api.statistics("trends"))["points"]) == 3


async def test_solves_at_the_same_time_are_ordered_as_in_the_history(api: Api) -> None:
    session = await api.add_session()
    ids = sorted(uuid4() for _ in range(4))
    # Stored in another order than the one that counts.
    await api.add_solves(
        session,
        [40_000, 10_000, 30_000, 20_000],
        ids=[ids[3], ids[0], ids[2], ids[1]],
        step=timedelta(0),
    )

    history = (await api.get("/api/v1/solves")).json()["items"]
    points = (await api.statistics("trends"))["points"]

    assert [solve["duration_ms"] for solve in history] == [
        40_000,
        30_000,
        20_000,
        10_000,
    ]
    assert [point["mean_ms"] for point in points] == [10_000, 20_000, 30_000, 40_000]
    mo3 = await api.metric("MO3")
    assert mo3["current"] == _time(30_000)
    assert _result(mo3["best"]) == _time(20_000)


@pytest.mark.parametrize("name", ["overview", "times", "trends"])
async def test_statistics_of_one_session_leave_out_the_others(
    api: Api, name: str
) -> None:
    first, second = await api.add_session(), await api.add_session()
    await api.add_solves(first, [10_000, 11_000])
    alone = await api.statistics(name)

    await api.add_solves(second, [5_000], start=NOW + timedelta(hours=1))

    assert await api.statistics(name, first) == alone
    assert await api.statistics(name) != alone


@pytest.mark.parametrize("name", ["overview", "times", "trends"])
async def test_cubes_are_never_compared(api: Api, name: str) -> None:
    usual, small = await api.add_session(), await api.add_session(puzzle="CUBE_2")
    await api.add_solves(usual, [10_000, 11_000])
    alone = await api.statistics(name)

    await api.add_solves(small, [2_000, 3_000], start=NOW + timedelta(hours=1))

    assert await api.statistics(name) == alone
    assert await api.statistics(name, puzzle="CUBE_3") == alone
    of_small = await api.statistics(name, small)
    assert of_small != alone
    assert await api.statistics(name, puzzle="CUBE_2") == of_small
    assert await api.statistics(name, puzzle="CUBE_4") not in (alone, of_small)


async def test_averages_of_all_solves_never_mix_sessions(
    api: Api, monkeypatch: pytest.MonkeyPatch
) -> None:
    older, newer = await api.add_session(), await api.add_session()
    # The user goes back to the first session once: by time, the last five are
    # 9, 9, 7, 7 and 7 seconds.
    await api.add_solves(older, [12_000, 11_000, 10_000])
    await api.add_solves(newer, [20_000], start=NOW + timedelta(hours=1))
    await api.add_solves(older, [9_000, 9_000], start=NOW + timedelta(hours=2))
    await api.add_solves(newer, [7_000] * 3, start=NOW + timedelta(hours=3))

    for part in (1_000, 2):
        monkeypatch.setattr(repositories, "_TIMES_PART", part)
        times = await api.statistics("times")
        metrics = {item["metric"]: item for item in times["metrics"]}

        assert times["solve_count"] == 9
        assert metrics["MO3"]["current"] == _time(7_000)
        assert _result(metrics["MO3"]["best"]) == _time(7_000)
        # Only the older session has five solves.
        assert metrics["AO5"]["current"] is None
        # Its first solve was made two hours before the last.
        assert metrics["AO5"]["best"] == {
            **_time(10_000),
            "session_id": str(older),
            "first_solved_at": "2026-12-23T12:00:00Z",
            "last_solved_at": "2026-12-23T14:01:00Z",
        }
        for name, metric in metrics.items():
            alone = [await api.metric(name, session) for session in (older, newer)]
            bests = [
                item["best"]["time_ms"] for item in alone if item["best"] is not None
            ]
            assert _result(metric["best"]) == (_time(min(bests)) if bests else None)


async def test_the_solves_of_a_best_average_are_returned(api: Api) -> None:
    session, other = await api.add_session(), await api.add_session()
    ids = await api.add_solves(
        session, [30_000, 12_000, (8_000, "PLUS_TWO"), 9_000, DNF, 11_000, 30_000]
    )
    await api.add_solves(other, [8_000] * 4, start=NOW + timedelta(hours=1))

    best = await api.statistics("times/AO5/best")

    assert best["metric"] == "AO5"
    assert best["result"] == _time(11_000)
    assert _result((await api.metric("AO5"))["best"]) == best["result"]
    assert best["solves"][1] == {
        "id": str(ids[2]),
        "session_id": str(session),
        "duration_ms": 8_000,
        "penalty": "PLUS_TWO",
        "scramble": None,
        "solved_at": "2026-12-23T12:02:00Z",
        "is_left_out": False,
    }
    # Oldest first. The fastest solve and the DNF do not count.
    assert [(item["id"], item["is_left_out"]) for item in best["solves"]] == [
        (str(ids[1]), False),
        (str(ids[2]), False),
        (str(ids[3]), True),
        (str(ids[4]), True),
        (str(ids[5]), False),
    ]
    assert await api.statistics("times/AO5/best", session) == best
    # Too few solves, in one session and in any.
    for name, chosen in (("AO5", other), ("AO12", None)):
        assert await api.statistics(f"times/{name}/best", chosen) == {
            "metric": name,
            "result": None,
            "solves": [],
        }


async def test_a_solve_saved_meanwhile_does_not_move_the_best_ones(
    api: Api, monkeypatch: pytest.MonkeyPatch
) -> None:
    session = await api.add_session()
    ids = await api.add_solves(session, [10_000, 20_000])
    list_solves = repositories.SqlAlchemySolveRepository.list_solves
    reads = 0

    async def after_another_save(*args: Any, **options: Any) -> Any:
        nonlocal reads
        reads += 1
        if reads == 1:
            await api.add_solves(session, [30_000], start=NOW + timedelta(hours=1))
        return await list_solves(*args, **options)

    monkeypatch.setattr(
        repositories.SqlAlchemySolveRepository, "list_solves", after_another_save
    )

    best = await api.statistics("times/SINGLE/best")

    assert reads == 2
    assert best["result"] == _time(10_000)
    assert [item["id"] for item in best["solves"]] == [str(ids[0])]


@pytest.mark.parametrize("newest", [0, 1])
async def test_the_solve_id_decides_which_session_has_the_newest_solve(
    api: Api, newest: int
) -> None:
    # Once with the smaller session id and once with the larger one.
    sessions = sorted([await api.add_session(), await api.add_session()])
    low, high = sorted([uuid4(), uuid4()])
    await api.add_solves(sessions[newest], [15_000], ids=[high])
    # Three solves, the last of them at the same time.
    await api.add_solves(
        sessions[1 - newest],
        [20_000] * 3,
        start=NOW - timedelta(minutes=2),
        ids=[uuid4(), uuid4(), low],
    )

    assert (await api.metric("SINGLE"))["current"] == _time(15_000)
    assert (await api.metric("MO3"))["current"] is None


@pytest.mark.parametrize(
    "name", ["overview", "times", "times/SINGLE/best", "trends", "steps"]
)
async def test_solves_of_another_user_never_count(api: Api, name: str) -> None:
    empty = await api.statistics(name)
    foreign = await api.add_session(api.other_user)
    await api.add_solves(foreign, [5_000, 6_000, 7_000], user=api.other_user)

    assert await api.statistics(name) == empty
    # Answered like a session that does not exist.
    assert await api.statistics(name, foreign) == empty
    assert await api.statistics(name, uuid4()) == empty


NO_AVERAGES = dict.fromkeys(("mo3", "ao5", "ao12", "ao25", "ao50", "ao100"))


async def test_trend_shows_up_to_100_solves_one_by_one(api: Api) -> None:
    session = await api.add_session()
    attempts: list[Attempt] = [10_000 + number for number in range(98)]
    await api.add_solves(session, [*attempts, (9_000, "PLUS_TWO"), DNF])

    points = (await api.statistics("trends"))["points"]

    assert [point["mean_ms"] for point in points] == [
        *range(10_000, 10_098),
        11_000,
        None,
    ]
    assert points[0] == {
        "first_solved_at": "2026-12-23T12:00:00Z",
        "last_solved_at": "2026-12-23T12:00:00Z",
        "solve_count": 1,
        "dnf_count": 0,
        "mean_ms": 10_000,
        "best_ms": 10_000,
        **NO_AVERAGES,
    }


async def test_trend_groups_a_longer_history(api: Api) -> None:
    session = await api.add_session()
    # The first group is 10 000, a DNF and 12 001; the last has one solve.
    await api.add_solves(session, [10_000, DNF, 12_001, *[20_000] * 199])

    points = (await api.statistics("trends"))["points"]

    assert [point["solve_count"] for point in points] == [3] * 67 + [1]
    assert points[0] == {
        "first_solved_at": "2026-12-23T12:00:00Z",
        "last_solved_at": "2026-12-23T12:02:00Z",
        "solve_count": 3,
        "dnf_count": 1,
        "mean_ms": 11_001,
        "best_ms": 10_000,
        **NO_AVERAGES,
        # Already with three solves, and one of them is a DNF.
        "mo3": {"is_dnf": True, "time_ms": None},
    }
    assert sum(point["solve_count"] for point in points) == 202


async def test_trend_shows_the_average_of_12_at_each_solve(api: Api) -> None:
    session = await api.add_session()
    await api.add_solves(session, [*range(10_000, 23_000, 1_000), DNF, DNF])

    points = (await api.statistics("trends", session))["points"]

    # Without the fastest and the slowest of the last twelve.
    dnf = {"is_dnf": True, "time_ms": None}
    assert [point["ao12"] for point in points] == [
        *[None] * 11,
        _time(15_500),
        _time(16_500),
        _time(17_500),
        dnf,
    ]


async def test_trend_has_every_average_as_soon_as_there_are_enough_solves(
    api: Api,
) -> None:
    session = await api.add_session()
    await api.add_solves(session, [*range(1_000, 101_000, 1_000)])

    points = (await api.statistics("trends", session))["points"]

    # The times rise evenly, so each average is the one in the middle.
    for name, solves in [
        ("mo3", 3),
        ("ao5", 5),
        ("ao12", 12),
        ("ao25", 25),
        ("ao50", 50),
        ("ao100", 100),
    ]:
        averages = [point[name] for point in points]
        assert averages[: solves - 1] == [None] * (solves - 1)
        assert averages[solves - 1 :] == [
            _time(last * 1_000 - (solves - 1) * 500) for last in range(solves, 101)
        ]


async def test_averages_of_a_trend_never_mix_sessions(api: Api) -> None:
    session, other = await api.add_session(), await api.add_session()
    # One solve of each session after the other.
    await api.add_solves(session, [10_000] * 120, step=timedelta(minutes=2))
    await api.add_solves(
        other,
        [20_000] * 120,
        start=NOW + timedelta(minutes=1),
        step=timedelta(minutes=2),
    )

    points = (await api.statistics("trends"))["points"]

    # Three solves in each point, so the last ones alternate as well.
    assert [point["solve_count"] for point in points] == [3] * 80
    assert [point["ao12"] for point in points[:7]] == [None] * 7
    assert [point["ao12"] for point in points[7:]] == [
        _time(20_000 if number % 2 else 10_000) for number in range(7, 80)
    ]


async def test_a_history_read_in_parts_gives_the_same_times(
    api: Api, monkeypatch: pytest.MonkeyPatch
) -> None:
    session = await api.add_session()
    await api.add_solves(session, [*range(20_000, 20_120), DNF, 15_000])
    whole = await api.statistics("times")

    monkeypatch.setattr(repositories, "_TIMES_PART", 7)

    assert await api.statistics("times") == whole
    assert whole["solve_count"] == 122


async def test_times_cover_only_the_newest_solves_of_a_huge_history(
    api: Api, monkeypatch: pytest.MonkeyPatch
) -> None:
    session = await api.add_session()
    await api.add_solves(session, [5_000, 11_000, 12_000, 13_000])
    monkeypatch.setattr(statistics_service, "MAX_SOLVES_FOR_TIMES", 3)

    times = await api.statistics("times")

    assert (times["solve_count"], times["mean_ms"]) == (3, 12_000)
    assert _result((await api.metric("SINGLE"))["best"]) == _time(11_000)


async def _add_steps(api: Api, session_id: UUID, *solves: Steps) -> list[UUID]:
    """Store solves with steps, oldest first."""
    ids = await api.add_solves(session_id, [duration_ms for _, duration_ms in solves])
    async with api.sessions.begin() as database:
        for solve_id, (ends, _) in zip(ids, solves, strict=True):
            solve = await database.get_one(SolveModel, solve_id)
            solve.step_ends_ms = ends
    return ids


async def test_steps_have_their_mean_and_best_time(api: Api) -> None:
    session_id = await api.add_session()
    await _add_steps(
        api, session_id, ([2_000, 9_000], 12_000), ([3_001, 9_000], 12_500)
    )
    # The newest solve has no steps, which leaves the others as they are.
    await api.add_solves(session_id, [8_000], start=NOW + timedelta(hours=1))

    assert await api.statistics("steps") == {
        "solve_count": 2,
        "steps": [
            {"mean_ms": 2_501, "best_ms": 2_000},
            {"mean_ms": 6_500, "best_ms": 5_999},
            {"mean_ms": 3_250, "best_ms": 3_000},
        ],
    }


async def test_steps_are_those_of_the_newest_solve_that_has_any(api: Api) -> None:
    session_id = await api.add_session()
    other_session_id = await api.add_session()
    ids = await _add_steps(
        api,
        session_id,
        ([2_000, 9_000, 10_000], 12_000),
        ([1_000, 8_000], 11_000),
        ([1_500], 11_000),
        ([3_000, 8_000], 13_000),
        # A DNF says nothing about how fast a step is.
        ([100], 200),
    )
    async with api.sessions.begin() as database:
        (await database.get_one(SolveModel, ids[-1])).penalty = "DNF"

    statistics = await api.statistics("steps", session_id)

    assert statistics["solve_count"] == 2
    assert [step["best_ms"] for step in statistics["steps"]] == [1_000, 5_000, 3_000]
    empty = {"solve_count": 0, "steps": []}
    assert await api.statistics("steps", other_session_id) == empty


async def test_steps_are_about_the_newest_solves(
    api: Api, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(statistics_service, "MAX_SOLVES_WITH_STEPS", 2)
    session_id = await api.add_session()
    solves: list[Steps] = [([1_000], 5_000), ([2_000], 5_000), ([4_000], 5_000)]
    await _add_steps(api, session_id, *solves)

    statistics = await api.statistics("steps")

    assert statistics["solve_count"] == 2
    assert statistics["steps"][0] == {"mean_ms": 3_000, "best_ms": 2_000}


async def _months(api: Api, time_zone: str = "UTC", **params: str) -> list[Any]:
    response = await api.get(
        "/api/v1/statistics/months", params={"time_zone": time_zone, **params}
    )
    assert response.status_code == 200, response.text
    months: list[Any] = response.json()["months"]
    return months


@pytest.fixture
def _in_december(monkeypatch: pytest.MonkeyPatch) -> None:
    class Clock(datetime):
        @classmethod
        def now(cls, tz: tzinfo | None = None) -> datetime:
            return NOW

    monkeypatch.setattr(statistics_service, "datetime", Clock)


@pytest.mark.usefixtures("_in_december")
async def test_months_are_compared_newest_first(api: Api) -> None:
    session_id = await api.add_session()
    october = datetime(2026, 10, 5, tzinfo=UTC)
    await api.add_solves(session_id, [30_000, (31_000, "PLUS_TWO"), DNF], start=october)
    await api.add_solves(session_id, [DNF], start=datetime(2025, 12, 31, tzinfo=UTC))
    await api.add_solves(session_id, [20_000], start=NOW)

    assert await _months(api) == [
        {
            "month": "2026-12",
            "solve_count": 1,
            "dnf_count": 0,
            "mean_ms": 20_000,
            "best_ms": 20_000,
        },
        {
            "month": "2026-10",
            "solve_count": 3,
            "dnf_count": 1,
            "mean_ms": 31_500,
            "best_ms": 30_000,
        },
        {
            "month": "2025-12",
            "solve_count": 1,
            "dnf_count": 1,
            "mean_ms": None,
            "best_ms": None,
        },
    ]


@pytest.mark.usefixtures("_in_december")
async def test_a_month_begins_at_midnight_of_the_user(api: Api) -> None:
    session_id = await api.add_session()
    # In Warsaw it is already November, in New York still October.
    late = datetime(2026, 10, 31, 23, 30, tzinfo=UTC)
    await api.add_solves(session_id, [20_000], start=late)

    assert [month["month"] for month in await _months(api, "Europe/Warsaw")] == [
        "2026-11"
    ]
    assert [month["month"] for month in await _months(api, "America/New_York")] == [
        "2026-10"
    ]


@pytest.mark.usefixtures("_in_december")
async def test_months_are_those_of_one_user_and_session(api: Api) -> None:
    session_id, other_session_id = await api.add_session(), await api.add_session()
    foreign_session_id = await api.add_session(api.other_user)
    await api.add_solves(session_id, [20_000], start=NOW)
    await api.add_solves(other_session_id, [10_000], start=NOW)
    await api.add_solves(foreign_session_id, [5_000], start=NOW, user=api.other_user)

    [month] = await _months(api)
    assert (month["solve_count"], month["best_ms"]) == (2, 10_000)
    [month] = await _months(api, session_id=str(session_id))
    assert (month["solve_count"], month["best_ms"]) == (1, 20_000)
    assert await _months(api, session_id=str(foreign_session_id)) == []


@pytest.mark.usefixtures("_in_december")
async def test_solves_of_more_than_ten_years_ago_have_no_month(api: Api) -> None:
    session_id = await api.add_session()
    await api.add_solves(session_id, [9_000], start=datetime(2016, 12, 31, tzinfo=UTC))
    await api.add_solves(session_id, [8_000], start=datetime(2017, 1, 1, tzinfo=UTC))

    assert [month["month"] for month in await _months(api)] == ["2017-01"]
