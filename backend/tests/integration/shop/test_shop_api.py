"""Coins and the shop against PostgreSQL."""

import asyncio
from collections.abc import AsyncIterator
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
from src.modules.content_management.application.course_content import AuthoredLesson
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.models import UserModel
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
)
from src.modules.practice.infrastructure.models import DrillResultModel
from src.modules.shop.infrastructure.models import CoinEntryModel, LookModel
from src.modules.solving.infrastructure.models import SolveModel, SolveSessionModel
from src.shared.domain import UserId
from tests.integration.isolated_database import isolated_database
from tests.integration.learning.test_course_content import import_courses
from tests.unit.content_management.builders import course, lesson, section

type Sessions = async_sessionmaker[AsyncSession]

pytestmark = pytest.mark.anyio

NOW = datetime(2026, 12, 26, 12, tzinfo=UTC)
NOTATION, CROSS, CORNERS = lesson("Notation"), lesson("Cross"), lesson("Corners")
FIRST_LOOK = {
    "digits": "DIGITS_ROUND",
    "mat": "MAT_SLATE",
    "stickers": "STICKERS_CLASSIC",
}


@pytest.fixture(scope="module")
async def isolated_session_factory() -> AsyncIterator[Sessions]:
    # Shared by the module, because creating all tables takes seconds. Every test
    # creates its own users.
    async with isolated_database() as engine:
        sessions = async_sessionmaker(engine, expire_on_commit=False)
        await import_courses(sessions, course(section(NOTATION, CROSS, CORNERS)))
        yield sessions


class Api(httpx2.AsyncClient):
    """Client whose requests are authenticated as ``user``."""

    user: UserId
    sessions: Sessions

    async def read(self, path: str) -> dict[str, Any]:
        response = await self.get(path)
        assert response.status_code == 200, response.text
        return response.json()

    async def item(self, name: str) -> dict[str, Any]:
        items = (await self.read("shop"))["items"]
        return next(item for item in items if item["item"] == name)

    async def coins(self) -> list[tuple[str, int, int]]:
        """What changed the coins, by how much, and the balance after it."""
        items = (await self.read("shop/coins"))["items"]
        return [(item["reference"], item["amount"], item["balance"]) for item in items]

    async def buy(self, item: str) -> httpx2.Response:
        return await self.post(f"shop/items/{item}/buy")

    async def use(self, item: str) -> httpx2.Response:
        return await self.post(f"shop/items/{item}/use")

    async def store(self, *models: Any) -> None:
        async with self.sessions.begin() as session:
            session.add_all(models)

    async def count(self, model: Any) -> int:
        async with self.sessions() as session:
            query = select(func.count()).where(model.user_id == self.user.value)
            return await session.scalar(query) or 0

    async def solve(self, duration_ms: int) -> None:
        """Save a solve of a day ago."""
        session_id = uuid4()
        await self.store(
            SolveSessionModel(
                id=session_id,
                user_id=self.user.value,
                name=str(session_id),
                created_at=NOW,
                updated_at=NOW,
            )
        )
        await self.store(
            SolveModel(
                id=uuid4(),
                user_id=self.user.value,
                session_id=session_id,
                duration_ms=duration_ms,
                penalty="NONE",
                solved_at=datetime.now(UTC) - timedelta(days=1),
                created_at=NOW,
                updated_at=NOW,
            )
        )

    async def complete(self, item: AuthoredLesson) -> str:
        response = await self.post(f"lessons/{item.id}/complete")
        assert response.status_code == 200, response.text
        return response.json()["completed_at"]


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
        client.user = UserId.new()
        client.sessions = isolated_session_factory
        await client.store(
            UserModel(
                id=client.user.value,
                email=f"{client.user}@example.test",
                password_hash="hash",
                is_active=True,
                is_verified=True,
                created_at=NOW,
                updated_at=NOW,
            )
        )
        limiter.reset()
        api_app.dependency_overrides[get_session] = session
        api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=client.user, roles=(Role.USER,), session_id=uuid4()
        )
        try:
            yield client
        finally:
            api_app.dependency_overrides.clear()


async def test_a_new_user_has_the_first_look_and_no_coins(api: Api) -> None:
    shop = await api.read("shop")

    assert shop["coins"] == 0
    assert [item["item"] for item in shop["items"] if item["is_owned"]] == [
        *FIRST_LOOK.values()
    ]
    assert all(item["is_in_use"] == item["is_owned"] for item in shop["items"])
    assert await api.read("shop/coins") == {"coins": 0, "items": []}
    assert await api.read("shop/look") == FIRST_LOOK
    # Only looking around stores nothing.
    assert await api.count(LookModel) == 0


async def test_deeds_bring_coins_once(api: Api) -> None:
    await api.solve(58_410)
    completed_at = await api.complete(NOTATION)

    first = await api.read("shop/coins")

    assert first["coins"] == 140
    # The latest first. Both achievements are from the same solve.
    latest, *achievements = first["items"]
    assert latest == {
        "source": "LESSON",
        "reference": str(NOTATION.id),
        "amount": 20,
        "balance": 140,
        "happened_at": completed_at,
    }
    assert {(item["reference"], item["amount"]) for item in achievements} == {
        ("FIRST_SOLVE", 20),
        ("SUB_60", 100),
    }
    assert achievements[-1]["balance"] == achievements[-1]["amount"]
    assert await api.read("shop/coins") == first


async def test_a_challenge_brings_coins(api: Api) -> None:
    await api.store(
        *(
            DrillResultModel(
                id=uuid4(),
                user_id=api.user.value,
                drill="NAME_THE_CASE",
                attempt_count=10,
                success_count=3,
                average_ms=2_000,
                finished_at=NOW,
                created_at=NOW,
            )
            for _ in range(5)
        )
    )

    assert await api.coins() == [("2026-12-21 DRILLS", 20, 20)]


async def test_requests_at_the_same_time_reward_a_deed_once(api: Api) -> None:
    await api.solve(58_410)

    paths = ["shop", "shop/coins", "shop", "shop/coins"]
    answers = await asyncio.gather(*(api.read(path) for path in paths))

    assert [answer["coins"] for answer in answers] == [120] * 4
    assert await api.count(CoinEntryModel) == 2


async def test_coins_stay_when_the_solve_is_deleted(
    api: Api, isolated_session_factory: Sessions
) -> None:
    await api.solve(58_410)
    before = await api.read("shop/coins")

    async with isolated_session_factory.begin() as session:
        await session.execute(
            delete(SolveModel).where(SolveModel.user_id == api.user.value)
        )

    assert await api.read("shop/coins") == before


async def test_buying_takes_the_coins_and_gives_the_item(api: Api) -> None:
    await api.solve(58_410)

    # The coins of the solve are there, although nobody has looked at them yet.
    response = await api.buy("DIGITS_STICKERS")

    assert response.status_code == 200, response.text
    assert response.json()["coins"] == 60
    assert response.json() == await api.read("shop")
    item = await api.item("DIGITS_STICKERS")
    assert item["is_owned"] is True
    assert item["is_in_use"] is False
    assert item["bought_at"] is not None
    assert (await api.coins())[0] == ("DIGITS_STICKERS", -60, 60)


async def test_an_item_is_bought_only_once(api: Api) -> None:
    await api.solve(58_410)
    assert (await api.buy("MAT_MOSS")).status_code == 200

    assert (await api.buy("MAT_MOSS")).status_code == 409
    assert (await api.buy("MAT_SLATE")).status_code == 409

    assert (await api.read("shop"))["coins"] == 80


async def test_an_item_that_is_not_on_sale_cannot_be_bought(api: Api) -> None:
    await api.solve(58_410)

    assert (await api.buy("MAT_PLUM")).status_code == 409

    assert (await api.read("shop"))["coins"] == 120


async def test_too_few_coins_buy_nothing(api: Api) -> None:
    await api.solve(58_410)

    assert (await api.buy("STICKERS_BRIGHT")).status_code == 409
    assert (await api.item("STICKERS_BRIGHT"))["is_owned"] is False

    # With one lesson, ten coins are missing.
    await api.complete(NOTATION)
    assert (await api.buy("STICKERS_BRIGHT")).status_code == 409


async def test_exactly_the_price_is_enough(api: Api) -> None:
    await api.solve(58_410)
    await api.complete(NOTATION)

    assert (await api.buy("STICKERS_PASTEL")).status_code == 200
    assert (await api.buy("MAT_MOSS")).status_code == 200

    assert (await api.read("shop"))["coins"] == 0


async def test_purchases_at_the_same_time_cannot_spend_the_same_coins(
    api: Api,
) -> None:
    await api.solve(58_410)

    # 120 coins are enough for one of the two, and the first cannot be bought twice.
    answers = await asyncio.gather(
        api.buy("STICKERS_PASTEL"),
        api.buy("STICKERS_EARTH"),
        api.buy("STICKERS_PASTEL"),
    )

    assert sorted(answer.status_code for answer in answers) == [200, 409, 409]
    assert (await api.read("shop"))["coins"] == 20


async def test_only_an_owned_item_can_be_used(api: Api) -> None:
    await api.solve(58_410)
    assert (await api.use("MAT_MOSS")).status_code == 409
    assert await api.read("shop/look") == FIRST_LOOK

    await api.buy("MAT_MOSS")
    response = await api.use("MAT_MOSS")

    assert response.status_code == 200, response.text
    assert response.json() == FIRST_LOOK | {"mat": "MAT_MOSS"}
    assert await api.read("shop/look") == response.json()
    assert (await api.item("MAT_MOSS"))["is_in_use"] is True
    assert (await api.item("MAT_SLATE"))["is_in_use"] is False

    # The free one can be used again.
    assert (await api.use("MAT_SLATE")).json() == FIRST_LOOK


async def test_an_unknown_item_is_rejected(api: Api) -> None:
    assert (await api.buy("MAT_GOLD")).status_code == 422
    assert (await api.use("MAT_GOLD")).status_code == 422


async def test_everything_goes_with_the_account(
    api: Api, isolated_session_factory: Sessions
) -> None:
    await api.solve(58_410)
    await api.buy("MAT_MOSS")
    assert await api.count(CoinEntryModel) == 3
    assert await api.count(LookModel) == 1

    async with isolated_session_factory.begin() as session:
        await session.execute(delete(UserModel).where(UserModel.id == api.user.value))

    assert await api.count(CoinEntryModel) == 0
    assert await api.count(LookModel) == 0
