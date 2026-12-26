"""The weekly competition against PostgreSQL."""

import asyncio
from collections.abc import AsyncIterator
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from random import Random
from typing import Any

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from src.composition.community import VISIBLE_USERS
from src.main import api_app
from src.modules.community.application.competition_service import CompetitionService
from src.modules.community.application.exceptions import (
    CompetitionNotFoundError,
    CompetitionOverError,
)
from src.modules.community.domain import CompetitionSolve
from src.modules.community.infrastructure.unit_of_work import (
    SqlAlchemyCommunityUnitOfWork,
)
from src.modules.identity.presentation.dependencies import get_current_user
from src.modules.solving.domain import Penalty
from src.modules.user_profiles.infrastructure.repositories import (
    SqlAlchemyUserProfileRepository,
)
from src.shared.domain import UserId
from tests.integration.community.community_api import (
    CommunityApi,
    Sessions,
    community_api,
)

pytestmark = pytest.mark.anyio

ME = "competition/me"
SOLVES = "competition/me/solves"
RESULTS = "competition/results"
WEEK = date(2026, 12, 21)


@pytest.fixture
async def api(isolated_session_factory: Sessions) -> AsyncIterator[CommunityApi]:
    async with community_api(isolated_session_factory) as client:
        yield client


def _body(week: str, number: int, solve: int | tuple[int, str]) -> dict[str, Any]:
    duration_ms, penalty = solve if isinstance(solve, tuple) else (solve, "NONE")
    return {
        "week": week,
        "number": number,
        "duration_ms": duration_ms,
        "penalty": penalty,
    }


async def _compete(api: CommunityApi, *solves: int | tuple[int, str]) -> Any:
    """Solve the next cubes as the current user, and return the last answer."""
    own = await api.json("GET", ME)
    for solve in solves:
        body = _body(own["week"], len(own["solves"]) + 1, solve)
        own = await api.json("POST", SOLVES, json=body)
    return own


async def _results(api: CommunityApi) -> list[tuple[int, str, int | None, int | None]]:
    return [
        (
            item["place"],
            item["person"]["username"],
            item["average_ms"],
            item["best_ms"],
        )
        for item in (await api.json("GET", RESULTS))["items"]
    ]


async def test_everyone_gets_the_same_cubes_one_after_the_other(
    api: CommunityApi,
) -> None:
    cubes = []
    for username in ("first", "second"):
        api.act_as(await api.add_person(username))
        own = await api.json("GET", ME)
        assert own["solves"] == []
        assert own["average_ms"] is own["place"] is None
        seen = [own["next_cube"]]
        for _ in range(4):
            seen.append((await _compete(api, 12_000))["next_cube"])
        # Looking again changes nothing.
        assert (await api.json("GET", ME))["next_cube"] == seen[-1]
        assert (await _compete(api, 12_000))["next_cube"] is None
        cubes.append(seen)

    assert cubes[0] == cubes[1]
    assert len({str(cube) for cube in cubes[0]}) == 5
    assert len(cubes[0][0]["corners"]["pieces"]) == 8
    assert len(cubes[0][0]["edges"]["orientation"]) == 12


async def test_the_fifth_solve_brings_the_average_and_a_place(
    api: CommunityApi,
) -> None:
    api.act_as(await api.add_person("cuber"))

    own = await _compete(api, 12_000, 10_000, 14_000, (13_000, "PLUS_TWO"))
    assert (own["average_ms"], own["best_ms"], own["place"]) == (None, 10_000, None)
    # Nobody sees an entry before it is finished.
    assert await _results(api) == []

    own = await _compete(api, 13_000)

    assert (own["average_ms"], own["best_ms"], own["place"]) == (13_000, 10_000, 1)
    assert own["solves"][3] == {"duration_ms": 13_000, "penalty": "PLUS_TWO"}
    assert await _results(api) == [(1, "cuber", 13_000, 10_000)]


async def test_the_average_decides_and_then_the_best_solve(api: CommunityApi) -> None:
    dnf = (9_000, "DNF")
    entries: dict[str, tuple[int | tuple[int, str], ...]] = {
        "slow": (20_000,) * 5,
        "steady": (12_000,) * 5,
        "lucky": (12_000, 12_000, 12_000, 12_000, 8_000),
        "same": (12_000,) * 5,
        "unlucky": (dnf, dnf, 10_000, 10_000, 10_000),
        "none": (dnf,) * 5,
    }
    for username, solves in entries.items():
        api.act_as(await api.add_person(username))
        await _compete(api, *solves)

    assert await _results(api) == [
        (1, "lucky", 12_000, 8_000),
        (2, "steady", 12_000, 12_000),
        (2, "same", 12_000, 12_000),
        (4, "slow", 20_000, 20_000),
        (5, "unlucky", None, 10_000),
        (6, "none", None, None),
    ]


async def test_only_visible_profiles_have_a_place(api: CommunityApi) -> None:
    shy = await api.add_person("shy", is_public=False)
    api.act_as(shy)
    own = await _compete(api, *[10_000] * 5)
    assert (own["is_visible"], own["place"], own["average_ms"]) == (False, None, 10_000)

    api.act_as(await api.add_person("open"))
    assert (await _compete(api, *[20_000] * 5))["place"] == 1
    assert [name for _, name, *_ in await _results(api)] == ["open"]


async def test_sending_a_solve_again_changes_nothing(api: CommunityApi) -> None:
    api.act_as(await api.add_person("cuber"))
    first = await _compete(api, 12_000)

    again = await api.json("POST", SOLVES, json=_body(first["week"], 1, 12_000))

    assert again == first


@pytest.mark.parametrize("number", [1, 3, 5])
async def test_a_saved_solve_stays_and_none_is_skipped(
    api: CommunityApi, number: int
) -> None:
    api.act_as(await api.add_person("cuber"))
    week = (await _compete(api, 12_000))["week"]

    body = _body(week, number, 11_000)

    assert await api.status("POST", SOLVES, json=body) == 409
    assert len((await api.json("GET", ME))["solves"]) == 1


async def test_solves_sent_at_the_same_time_take_one_place(api: CommunityApi) -> None:
    api.act_as(await api.add_person("cuber"))
    week = (await api.json("GET", ME))["week"]

    answers = await asyncio.gather(
        *(
            api.status("POST", SOLVES, json=_body(week, 1, 12_000 + number))
            for number in range(5)
        )
    )

    assert sorted(answers) == [200, 409, 409, 409, 409]
    assert len((await api.json("GET", ME))["solves"]) == 1


@pytest.mark.parametrize(
    "changes",
    [{"duration_ms": 2_499}, {"number": 0}, {"number": 6}, {"penalty": "OK"}, {"x": 1}],
)
async def test_an_impossible_solve_is_refused(
    api: CommunityApi, changes: dict[str, Any]
) -> None:
    api.act_as(await api.add_person("cuber"))
    week = (await api.json("GET", ME))["week"]

    body = _body(week, 1, 12_000) | changes

    assert await api.status("POST", SOLVES, json=body) == 422


async def test_everyone_sees_the_results_but_only_users_compete(
    api: CommunityApi,
) -> None:
    api_app.dependency_overrides.pop(get_current_user)
    results = await api.json("GET", RESULTS)
    assert results["is_running"] is True
    assert results["items"] == []
    assert await api.status("GET", ME) == 401
    assert await api.status("POST", SOLVES, json=_body("2026-12-21", 1, 9_000)) == 401


@pytest.mark.parametrize("week", ["2026-12-14", "2026-12-22", "2099-01-05"])
async def test_a_week_without_a_competition_is_not_found(
    api: CommunityApi, week: str
) -> None:
    assert await api.status("GET", RESULTS, params={"week": week}) == 404


@dataclass
class SetClock:
    time: datetime = datetime(2026, 12, 27, 23, 59, 59, tzinfo=UTC)

    def now(self) -> datetime:
        return self.time


def _service(session: AsyncSession, clock: SetClock, seed: int) -> CompetitionService:
    work = SqlAlchemyCommunityUnitOfWork(
        session, SqlAlchemyUserProfileRepository(session), VISIBLE_USERS
    )
    return CompetitionService(work, clock, Random(seed))


async def _solve(
    api: CommunityApi, clock: SetClock, user_id: UserId, number: int
) -> None:
    solve = CompetitionSolve(duration_ms=12_000, penalty=Penalty.NONE)
    async with api.sessions() as session:
        await _service(session, clock, 1).add_solve(
            user_id, week=WEEK, number=number, solve=solve
        )


async def test_the_next_week_brings_new_cubes_and_keeps_the_results(
    api: CommunityApi,
) -> None:
    user_id = await api.add_person("cuber")
    clock = SetClock()
    for number in range(1, 5):
        await _solve(api, clock, user_id, number)
    async with api.sessions() as session:
        last_cube = (await _service(session, clock, 1).get_own(user_id)).next_cube
    await _solve(api, clock, user_id, 5)

    clock.time += timedelta(seconds=1)

    async with api.sessions() as session:
        service = _service(session, clock, 2)
        own = await service.get_own(user_id)
        assert own.entry.week == date(2026, 12, 28)
        assert own.entry.solves == ()
        assert own.next_cube not in {None, last_cube}
        now = await service.list_results(None)
        assert (now.is_running, now.results) == (True, [])
        before = await service.list_results(WEEK)
        assert before.is_running is False
        assert [item.person.user_id for item in before.results] == [user_id]
        with pytest.raises(CompetitionNotFoundError):
            await service.list_results(date(2027, 1, 4))
    with pytest.raises(CompetitionOverError):
        await _solve(api, clock, user_id, 5)


async def test_users_who_come_at_the_same_time_draw_the_cubes_once(
    api: CommunityApi,
) -> None:
    people = [await api.add_person(f"cuber_{number}") for number in range(5)]

    async def first_cube(user_id: UserId, seed: int) -> Any:
        async with api.sessions() as session:
            own = await _service(session, SetClock(), seed).get_own(user_id)
        return own.next_cube

    cubes = await asyncio.gather(
        *(first_cube(user_id, seed) for seed, user_id in enumerate(people))
    )

    assert len(set(cubes)) == 1
