"""The weekly challenges against PostgreSQL."""

from collections.abc import AsyncIterator, Iterable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any
from uuid import uuid4

import httpx2
import pytest
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.infrastructure.database.session import get_session
from src.main import api_app
from src.modules.algorithms.infrastructure.models import AlgorithmAttemptModel
from src.modules.algorithms.infrastructure.repositories import (
    SqlAlchemyAlgorithmAttemptRepository,
)
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.models import UserModel
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
)
from src.modules.practice.infrastructure.models import DrillResultModel
from src.modules.practice.infrastructure.repositories import (
    SqlAlchemyDrillResultRepository,
)
from src.modules.progression.application.challenge_service import (
    ChallengeService,
    WeekReader,
)
from src.modules.progression.infrastructure.unit_of_work import (
    SqlAlchemyProgressionUnitOfWork,
)
from src.modules.solving.infrastructure.models import SolveModel, SolveSessionModel
from src.modules.solving.infrastructure.repositories import (
    SqlAlchemySolveResultRepository,
)
from src.shared.domain import UserId, start_of
from tests.integration.isolated_database import isolated_database

type Sessions = async_sessionmaker[AsyncSession]

pytestmark = pytest.mark.anyio

# 50 solves, solves on 4 days and 5 drills.
WEEK = date(2026, 12, 21)
# 100 solves, 10 cases and 3 drills.
NEXT_WEEK = date(2026, 12, 28)


@dataclass
class SetClock:
    time: datetime

    def now(self) -> datetime:
        return self.time


@pytest.fixture(scope="module")
async def isolated_session_factory() -> AsyncIterator[Sessions]:
    # Shared by the module, because creating all tables takes seconds. Every test
    # creates its own user.
    async with isolated_database() as engine:
        yield async_sessionmaker(engine, expire_on_commit=False)


@dataclass
class Week:
    """One user, and a clock that the tests set."""

    sessions: Sessions
    user: UserId
    session_id: Any
    clock: SetClock
    # The first week with all challenges. By default, there is no Premium.
    all_since: date | None = date.min

    async def since(self, _user_id: UserId) -> date | None:
        return self.all_since

    async def store(self, *models: Any) -> None:
        async with self.sessions.begin() as session:
            session.add_all(models)

    async def solve(self, *times: datetime, user: UserId | None = None) -> None:
        await self.store(
            *(
                SolveModel(
                    id=uuid4(),
                    user_id=(user or self.user).value,
                    session_id=self.session_id,
                    duration_ms=20_000,
                    penalty="NONE",
                    solved_at=time,
                    created_at=time,
                    updated_at=time,
                )
                for time in times
            )
        )

    async def finish_drills(self, *times: datetime) -> None:
        await self.store(
            *(
                DrillResultModel(
                    id=uuid4(),
                    user_id=self.user.value,
                    drill="NAME_THE_CASE",
                    attempt_count=10,
                    success_count=7,
                    finished_at=time,
                    created_at=time,
                )
                for time in times
            )
        )

    async def time_cases(self, cases: Iterable[str], first: datetime) -> None:
        await self.store(
            *(
                AlgorithmAttemptModel(
                    id=uuid4(),
                    user_id=self.user.value,
                    case_id=case,
                    duration_ms=2_000,
                    performed_at=first + timedelta(minutes=number),
                    created_at=first,
                )
                for number, case in enumerate(cases)
            )
        )

    async def challenges(self) -> dict[str, tuple[int, datetime | None]]:
        async with self.sessions() as session:
            own = await self._service(session).get_own(self.user)
        return {
            status.challenge.kind.value: (status.current, status.completed_at)
            for status in own.challenges
        }

    async def completed(self) -> list[tuple[date, str]]:
        async with self.sessions() as session:
            items = await self._service(session).list_completed(self.user)
        return [(item.week, item.kind.value) for item in items]

    async def locked(self) -> list[str]:
        async with self.sessions() as session:
            own = await self._service(session).get_own(self.user)
        return [
            status.challenge.kind.value for status in own.challenges if status.is_locked
        ]

    def _service(self, session: AsyncSession) -> ChallengeService:
        reader = WeekReader(
            solves=SqlAlchemySolveResultRepository(session),
            attempts=SqlAlchemyAlgorithmAttemptRepository(session),
            drills=SqlAlchemyDrillResultRepository(session),
        )
        work = SqlAlchemyProgressionUnitOfWork(session)
        return ChallengeService(reader, work, self.clock, self)


def _user_with_session(user: UserId, session_id: Any) -> list[Any]:
    now = start_of(WEEK)
    return [
        UserModel(
            id=user.value,
            email=f"{user.value}@example.test",
            password_hash="x",
            is_active=True,
            is_verified=True,
            created_at=now,
            updated_at=now,
        ),
        SolveSessionModel(
            id=session_id,
            user_id=user.value,
            name="Session 1",
            created_at=now,
            updated_at=now,
        ),
    ]


@pytest.fixture
async def week(isolated_session_factory: Sessions) -> Week:
    week = Week(
        sessions=isolated_session_factory,
        user=UserId.new(),
        session_id=uuid4(),
        clock=SetClock(datetime(2026, 12, 26, 12, tzinfo=UTC)),
    )
    user, session = _user_with_session(week.user, week.session_id)
    await week.store(user)
    await week.store(session)
    return week


def _at(day: int, hour: int = 10, minute: int = 0) -> datetime:
    return datetime(2026, 12, day, hour, minute, tzinfo=UTC)


async def test_nothing_is_done_at_first(week: Week) -> None:
    assert await week.challenges() == {
        "SOLVES": (0, None),
        "SOLVE_DAYS": (0, None),
        "DRILLS": (0, None),
    }
    assert await week.completed() == []


async def test_a_challenge_is_completed_when_its_number_is_reached(
    week: Week,
) -> None:
    await week.solve(*(_at(22, 10, minute) for minute in range(49)))
    assert (await week.challenges())["SOLVES"] == (49, None)

    await week.solve(_at(23), _at(24))

    assert await week.challenges() == {
        "SOLVES": (51, _at(23)),
        "SOLVE_DAYS": (3, None),
        "DRILLS": (0, None),
    }


async def test_a_day_counts_once_and_from_its_first_solve(week: Week) -> None:
    await week.solve(_at(21, 0), _at(21, 23, 59), _at(22), _at(23))
    assert (await week.challenges())["SOLVE_DAYS"] == (3, None)

    await week.solve(_at(26, 11), _at(26, 9))

    assert (await week.challenges())["SOLVE_DAYS"] == (4, _at(26, 9))


async def test_only_the_week_itself_counts(week: Week) -> None:
    await week.finish_drills(
        *(_at(20, 23, minute) for minute in range(9)),
        *(_at(21, 0, minute) for minute in range(4)),
        *(_at(28, 0, minute) for minute in range(2)),
    )
    assert (await week.challenges())["DRILLS"] == (4, None)
    assert await week.completed() == []

    # The next week asks for three.
    week.clock.time = _at(28, 1)
    assert (await week.challenges())["DRILLS"] == (2, None)
    await week.finish_drills(_at(28, 2))
    assert (await week.challenges())["DRILLS"] == (3, _at(28, 2))
    assert await week.completed() == [(NEXT_WEEK, "DRILLS")]


async def test_every_case_counts_once(week: Week) -> None:
    week.clock.time = _at(30)
    cases = [f"PLL-{number}" for number in range(10)]
    await week.time_cases([*cases[:9], *cases[:9]], _at(28))
    assert (await week.challenges())["CASES"] == (9, None)

    await week.time_cases([cases[9]], _at(29))

    assert (await week.challenges())["CASES"] == (10, _at(29))


async def test_a_week_that_is_over_is_still_completed(week: Week) -> None:
    await week.finish_drills(*(_at(22, 10, minute) for minute in range(5)))

    week.clock.time = _at(22) + timedelta(weeks=9)

    assert await week.completed() == [(WEEK, "DRILLS")]


async def test_a_completed_challenge_stays(week: Week) -> None:
    await week.solve(*(_at(22, 10, minute) for minute in range(50)))
    done_at = _at(22, 10, 49)
    assert (await week.challenges())["SOLVES"] == (50, done_at)

    async with week.sessions.begin() as session:
        await session.execute(
            delete(SolveModel).where(SolveModel.user_id == week.user.value)
        )

    assert (await week.challenges())["SOLVES"] == (0, done_at)
    assert await week.completed() == [(WEEK, "SOLVES")]


async def test_without_premium_only_the_first_challenge_counts(week: Week) -> None:
    week.all_since = None
    await week.solve(*(_at(22, 10, minute) for minute in range(50)))
    await week.finish_drills(*(_at(22, 10, minute) for minute in range(5)))

    assert await week.completed() == [(WEEK, "SOLVES")]
    assert await week.locked() == ["SOLVE_DAYS", "DRILLS"]


async def test_premium_opens_the_challenges_from_the_week_it_began(week: Week) -> None:
    week.all_since = NEXT_WEEK
    week.clock.time = _at(29)
    await week.finish_drills(*(_at(22, 10, minute) for minute in range(5)))
    await week.finish_drills(*(_at(28, 10, minute) for minute in range(3)))

    assert await week.completed() == [(NEXT_WEEK, "DRILLS")]
    assert await week.locked() == []


async def test_challenge_stays_completed_when_premium_ends(week: Week) -> None:
    await week.finish_drills(*(_at(22, 10, minute) for minute in range(5)))
    assert await week.completed() == [(WEEK, "DRILLS")]

    week.all_since = None

    assert await week.completed() == [(WEEK, "DRILLS")]
    assert await week.locked() == ["SOLVE_DAYS"]


async def test_solves_in_the_future_complete_nothing(week: Week) -> None:
    await week.solve(*(_at(29, 10, minute) for minute in range(59)))
    await week.solve(*(_at(29, 11, minute) for minute in range(59)))

    assert await week.completed() == []


async def test_other_users_do_not_count(week: Week) -> None:
    other = UserId.new()
    user, session = _user_with_session(other, uuid4())
    await week.store(user)
    await week.store(session)
    week.session_id, own_session = session.id, week.session_id
    await week.solve(*(_at(22, 10, minute) for minute in range(50)), user=other)
    week.session_id = own_session

    assert (await week.challenges())["SOLVES"] == (0, None)


async def test_the_api_shows_the_week_to_everyone_and_the_progress_to_users(
    week: Week,
) -> None:
    now = datetime.now(UTC)
    await week.solve(now)

    async def session() -> AsyncIterator[AsyncSession]:
        async with week.sessions() as opened:
            yield opened

    api_app.dependency_overrides[get_session] = session
    transport = httpx2.ASGITransport(app=api_app)
    try:
        async with httpx2.AsyncClient(
            transport=transport, base_url="http://test/api/v1/progression/"
        ) as client:
            public = (await client.get("challenges")).json()
            assert (await client.get("challenges/me")).status_code == 401
            api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
                id=week.user, roles=(Role.USER,), session_id=uuid4()
            )
            own = (await client.get("challenges/me")).json()
    finally:
        api_app.dependency_overrides.clear()

    assert len(public["items"]) == 3
    assert datetime.fromisoformat(public["ends_at"]) - datetime.fromisoformat(
        public["starts_at"]
    ) == timedelta(weeks=1)
    assert own.pop("completed_count") == 0
    assert [item.pop("is_locked") for item in own["items"]] == [False] * 3
    progress = [
        (item.pop("current"), item.pop("completed_at")) for item in own["items"]
    ]
    assert own == public
    # Every week asks for solves.
    assert (1, None) in progress
