"""The achievements and the goals against PostgreSQL."""

import asyncio
from collections.abc import AsyncIterator
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import httpx2
import pytest
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.rate_limiting import limiter
from src.infrastructure.database.session import get_session
from src.main import api_app
from src.modules.algorithms.domain import PLL_CASE_IDS
from src.modules.algorithms.infrastructure.models import AlgorithmAttemptModel
from src.modules.content_management.application.course_content import AuthoredLesson
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.models import UserModel
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
)
from src.modules.practice.infrastructure.models import DrillResultModel
from src.modules.progression.application.activity_reader import BEGINNER_COURSE_ID
from src.modules.progression.infrastructure.models import AchievementAwardModel
from src.modules.solving.infrastructure.models import SolveModel, SolveSessionModel
from src.shared.domain import UserId
from tests.integration.isolated_database import isolated_database
from tests.integration.learning.test_course_content import import_courses
from tests.unit.content_management.builders import course, lesson, section

type Sessions = async_sessionmaker[AsyncSession]

pytestmark = pytest.mark.anyio

NOW = datetime(2026, 12, 26, 12, tzinfo=UTC)
NOTATION, CROSS = lesson("Notation"), lesson("Cross")
COURSE = replace(course(section(NOTATION, CROSS)), id=BEGINNER_COURSE_ID)


@pytest.fixture(scope="module")
async def isolated_session_factory() -> AsyncIterator[Sessions]:
    # Shared by the module, because creating all tables takes seconds. Every test
    # creates its own users.
    async with isolated_database() as engine:
        sessions = async_sessionmaker(engine, expire_on_commit=False)
        await import_courses(sessions, COURSE)
        yield sessions


class Api(httpx2.AsyncClient):
    """Client whose requests are authenticated as ``user``."""

    user: UserId
    other_user: UserId
    sessions: Sessions

    async def progression(self) -> dict[str, Any]:
        response = await self.get("progression/achievements")
        assert response.status_code == 200, response.text
        return response.json()

    async def achievement(self, name: str) -> dict[str, Any]:
        items = (await self.progression())["items"]
        return next(item for item in items if item["achievement"] == name)

    async def earned(self) -> dict[str, str]:
        items = (await self.progression())["items"]
        return {
            item["achievement"]: item["earned_at"]
            for item in items
            if item["earned_at"]
        }

    async def goals(self) -> dict[str, int]:
        response = await self.get("progression/goals")
        assert response.status_code == 200, response.text
        return {item["kind"]: item["target"] for item in response.json()["items"]}

    async def set_goal(self, kind: str, target: int) -> None:
        response = await self.put(f"progression/goals/{kind}", json={"target": target})
        assert response.status_code == 204, response.text

    async def store(self, *models: Any) -> None:
        async with self.sessions.begin() as session:
            session.add_all(models)

    async def solve(
        self, *durations_ms: int, penalty: str = "NONE", puzzle: str = "CUBE_3"
    ) -> None:
        """Save solves a minute apart, the last one now."""
        session_id = uuid4()
        await self.store(
            SolveSessionModel(
                id=session_id,
                user_id=self.user.value,
                name=str(session_id),
                puzzle=puzzle,
                created_at=NOW,
                updated_at=NOW,
            )
        )
        count = len(durations_ms)
        await self.store(
            *(
                SolveModel(
                    id=uuid4(),
                    user_id=self.user.value,
                    session_id=session_id,
                    duration_ms=duration_ms,
                    penalty=penalty,
                    solved_at=_minutes_ago(count - 1 - index),
                    created_at=NOW,
                    updated_at=NOW,
                )
                for index, duration_ms in enumerate(durations_ms)
            )
        )

    async def complete(self, item: AuthoredLesson) -> str:
        response = await self.post(f"lessons/{item.id}/complete")
        assert response.status_code == 200, response.text
        return response.json()["completed_at"]


def _minutes_ago(minutes: int) -> datetime:
    return NOW - timedelta(minutes=minutes)


def _text(time: datetime) -> str:
    return time.isoformat().replace("+00:00", "Z")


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
    async with Api(transport=transport, base_url="http://test/api/v1/") as client:
        client.user, client.other_user = UserId.new(), UserId.new()
        client.sessions = isolated_session_factory
        await client.store(
            *(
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


async def test_a_new_user_starts_without_stars(api: Api) -> None:
    progression = await api.progression()

    assert (progression["stars"], progression["level"]) == (0, 1)
    assert [level["starts_at"] for level in progression["levels"]] == [
        *(0, 45, 135),
        *(270, 450, 675),
    ]
    assert len(progression["items"]) == 14
    assert await api.earned() == {}
    assert await api.achievement("SUB_60") == {
        "achievement": "SUB_60",
        "stars": 20,
        "earned_at": None,
        "unit": "MILLISECONDS",
        "current": None,
        "target": 60_000,
    }


async def test_solves_earn_their_achievements_at_the_time_they_were_made(
    api: Api,
) -> None:
    await api.solve(75_000, 59_999, 48_000)

    assert await api.earned() == {
        "FIRST_SOLVE": _text(_minutes_ago(2)),
        "SUB_60": _text(_minutes_ago(1)),
    }
    assert (await api.progression())["stars"] == 30
    assert (await api.achievement("SUB_30"))["current"] == 48_000
    assert (await api.achievement("CENTURY"))["current"] == 3


async def test_the_hundredth_solve_is_the_one_that_counts(api: Api) -> None:
    await api.solve(*[70_000] * 102)

    assert (await api.earned())["CENTURY"] == _text(_minutes_ago(2))


@pytest.mark.parametrize(
    ("duration_ms", "penalty"),
    [(60_000, "NONE"), (58_000, "PLUS_TWO"), (20_000, "DNF")],
)
async def test_the_time_that_counts_has_to_be_below_the_limit(
    api: Api, duration_ms: int, penalty: str
) -> None:
    await api.solve(duration_ms, penalty=penalty)

    assert list(await api.earned()) == ["FIRST_SOLVE"]


async def test_only_times_of_the_usual_cube_earn_achievements(api: Api) -> None:
    await api.solve(3_000, puzzle="CUBE_2")
    await api.solve(70_000)

    # Every solve counts, whichever cube it was.
    assert list(await api.earned()) == ["FIRST_SOLVE"]
    assert (await api.achievement("CENTURY"))["current"] == 2
    assert (await api.achievement("SUB_60"))["current"] == 70_000


async def test_an_achievement_stays_when_its_solve_is_deleted(
    api: Api, isolated_session_factory: Sessions
) -> None:
    await api.solve(55_000)
    before = await api.earned()

    async with isolated_session_factory.begin() as session:
        await session.execute(
            delete(SolveModel).where(SolveModel.user_id == api.user.value)
        )
    assert await api.earned() == before

    await api.solve(50_000)
    assert await api.earned() == before


async def test_lessons_earn_their_achievements(api: Api) -> None:
    first = await api.complete(NOTATION)
    assert await api.earned() == {"OFF_THE_GROUND": first}
    graduate = await api.achievement("BEGINNER_GRADUATE")
    assert (graduate["current"], graduate["target"]) == (1, 2)

    last = await api.complete(CROSS)
    assert await api.earned() == {"OFF_THE_GROUND": first, "BEGINNER_GRADUATE": last}


async def test_ten_right_answers_in_one_drill_are_needed(api: Api) -> None:
    def drill(success_count: int, minutes_ago: int) -> DrillResultModel:
        return DrillResultModel(
            id=uuid4(),
            user_id=api.user.value,
            drill="NAME_THE_CASE",
            attempt_count=10,
            success_count=success_count,
            average_ms=3_000,
            finished_at=_minutes_ago(minutes_ago),
            created_at=NOW,
        )

    await api.store(drill(9, 5), drill(7, 4))
    assert (await api.achievement("SHARP_EYE"))["current"] == 9
    assert await api.earned() == {}

    await api.store(drill(10, 3), drill(10, 2))
    assert await api.earned() == {"SHARP_EYE": _text(_minutes_ago(3))}


async def test_every_pll_case_has_to_be_timed(api: Api) -> None:
    def attempt(case_id: str, minutes_ago: int) -> AlgorithmAttemptModel:
        return AlgorithmAttemptModel(
            id=uuid4(),
            user_id=api.user.value,
            case_id=case_id,
            duration_ms=3_000,
            performed_at=_minutes_ago(minutes_ago),
            created_at=NOW,
        )

    *known, last = sorted(PLL_CASE_IDS)
    await api.store(
        *(attempt(case_id, 60 + number) for number, case_id in enumerate(known)),
        # Neither another attempt nor a case of OLL is a new case of PLL.
        *(attempt(case_id, 50) for case_id in (known[0], "oll-27")),
    )
    assert (await api.achievement("PLL_COMPLETE"))["current"] == 20
    assert await api.earned() == {}

    await api.store(attempt(last, 30), attempt(last, 10))
    assert await api.earned() == {"PLL_COMPLETE": _text(_minutes_ago(30))}


async def test_requests_at_once_store_an_achievement_once(
    api: Api, isolated_session_factory: Sessions
) -> None:
    await api.solve(55_000)

    answers = await asyncio.gather(*(api.earned() for _ in range(5)))

    assert all(answer == answers[0] for answer in answers)
    async with isolated_session_factory() as session:
        count = await session.scalar(
            select(func.count()).where(AchievementAwardModel.user_id == api.user.value)
        )
    assert count == 2


async def test_nothing_of_another_user_counts(api: Api) -> None:
    await api.solve(9_000)
    await api.complete(NOTATION)
    assert len(await api.earned()) == 7

    api.user = api.other_user

    assert await api.earned() == {}


async def test_there_is_one_goal_of_each_kind(api: Api) -> None:
    assert await api.goals() == {}

    await api.set_goal("SOLVES_A_DAY", 50)
    await api.set_goal("AO12", 20_000)
    await api.set_goal("SINGLE", 15_000)
    await api.set_goal("AO12", 18_000)

    assert list((await api.goals()).items()) == [
        ("SINGLE", 15_000),
        ("AO12", 18_000),
        ("SOLVES_A_DAY", 50),
    ]


async def test_setting_the_same_goal_again_changes_nothing(api: Api) -> None:
    await api.set_goal("AO5", 20_000)
    first = (await api.get("progression/goals")).json()

    await api.set_goal("AO5", 20_000)

    assert (await api.get("progression/goals")).json() == first


async def test_goal_can_be_removed(api: Api) -> None:
    await api.set_goal("AO5", 20_000)
    await api.set_goal("SINGLE", 15_000)

    for _ in range(2):
        response = await api.delete("progression/goals/AO5")
        assert response.status_code == 204

    assert await api.goals() == {"SINGLE": 15_000}


async def test_goals_belong_to_one_user(api: Api) -> None:
    await api.set_goal("AO5", 20_000)

    api.user, api.other_user = api.other_user, api.user
    assert await api.goals() == {}
    await api.delete("progression/goals/AO5")

    api.user, api.other_user = api.other_user, api.user
    assert await api.goals() == {"AO5": 20_000}


async def test_a_day_cannot_have_as_many_solves_as_a_time_has_milliseconds(
    api: Api,
) -> None:
    response = await api.put("progression/goals/SOLVES_A_DAY", json={"target": 20_000})

    assert response.status_code == 422
    assert await api.goals() == {}
