"""The solve endpoints against PostgreSQL."""

import asyncio
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

import httpx2
import pytest
from sqlalchemy import delete, func, select, text
from sqlalchemy.exc import IntegrityError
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
from src.modules.solving.infrastructure.models import SolveModel, SolveSessionModel
from src.shared.domain import UserId

type Sessions = async_sessionmaker[AsyncSession]

pytestmark = pytest.mark.anyio

SOLVES = "/api/v1/solves"
SESSIONS = "/api/v1/solve-sessions"
FOLDERS = "/api/v1/solve-session-folders"
NOW = datetime(2026, 12, 22, 12, tzinfo=UTC)


class Api(httpx2.AsyncClient):
    """Client whose requests are authenticated as ``user``."""

    user: UserId
    other_user: UserId

    async def save(self, **values: Any) -> dict[str, Any]:
        response = await self.post(SOLVES, json=_body(**values))
        assert response.status_code == 201, response.text
        return response.json()

    async def sessions(self) -> list[dict[str, Any]]:
        response = await self.get(SESSIONS)
        assert response.status_code == 200, response.text
        return response.json()["items"]

    async def create_session(self, name: str, **values: str) -> dict[str, Any]:
        response = await self.post(SESSIONS, json={"name": name} | values)
        assert response.status_code == 201, response.text
        return response.json()

    async def history(self, **query: Any) -> list[str]:
        response = await self.get(SOLVES, params=query)
        assert response.status_code == 200, response.text
        return [item["id"] for item in response.json()["items"]]


def _body(**values: Any) -> dict[str, Any]:
    return {"duration_ms": 12_500, "solved_at": "2026-12-22T12:00:00Z"} | values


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


async def test_saved_solve_keeps_the_measured_time_beside_the_penalty(
    api: Api,
) -> None:
    solve = await api.save(
        penalty="PLUS_TWO",
        scramble=" R U R' U' ",
        solved_at="2026-12-22T14:00:00.123+02:00",
    )

    assert solve["duration_ms"] == 12_500
    assert solve["penalty"] == "PLUS_TWO"
    assert solve["scramble"] == "R U R' U'"
    assert solve["solved_at"] == "2026-12-22T12:00:00.123000Z"
    stored = await api.get(f"{SOLVES}/{solve['id']}")
    assert stored.json() == solve


async def test_first_solve_creates_the_first_session(api: Api) -> None:
    solve = await api.save()

    [session] = await api.sessions()
    assert (session["name"], session["solve_count"]) == ("Session 1", 1)
    assert solve["session_id"] == session["id"]


async def test_concurrent_first_requests_create_one_session(api: Api) -> None:
    responses = await asyncio.gather(
        *(api.post(SOLVES, json=_body()) for _ in range(4)),
        *(api.get(SESSIONS) for _ in range(4)),
    )

    assert {response.status_code for response in responses} == {200, 201}
    [session] = await api.sessions()
    assert session["solve_count"] == 4


async def test_repeated_save_returns_the_stored_solve(api: Api) -> None:
    solve_id = str(uuid4())
    saved = await api.save(id=solve_id)

    # Also with a session that is gone and another value: nothing is changed.
    repeated = await api.post(
        SOLVES,
        json=_body(id=solve_id, session_id=str(uuid4()), duration_ms=1),
    )

    assert repeated.status_code == 200
    assert repeated.json() == saved
    assert await api.history() == [solve_id]


async def test_same_save_sent_twice_at_once_is_stored_once(api: Api) -> None:
    solve_id = str(uuid4())

    responses = await asyncio.gather(
        *(api.post(SOLVES, json=_body(id=solve_id)) for _ in range(5))
    )

    assert sorted(response.status_code for response in responses) == [200] * 4 + [201]
    assert await api.history() == [solve_id]


async def test_repeated_save_leaves_no_empty_first_session(
    api: Api, isolated_session_factory: Sessions
) -> None:
    solve_id, session_id = uuid4(), uuid4()
    times = {"created_at": NOW, "updated_at": NOW}
    owner = api.user.value
    async with isolated_session_factory() as other_request:
        other_request.add(
            SolveSessionModel(id=session_id, user_id=owner, name="Practice", **times)
        )
        await other_request.flush()
        other_request.add(
            SolveModel(
                id=solve_id,
                user_id=owner,
                session_id=session_id,
                duration_ms=12_500,
                penalty="NONE",
                solved_at=NOW,
                **times,
            )
        )
        await other_request.flush()
        # Sees no session yet, creates one, and then waits for the same id.
        repeated = asyncio.create_task(api.post(SOLVES, json=_body(id=str(solve_id))))
        waiting = text(
            "SELECT EXISTS (SELECT FROM pg_locks"
            " WHERE NOT granted AND locktype = 'transactionid')"
        )
        async with asyncio.timeout(10):
            while not await other_request.scalar(waiting):
                await asyncio.sleep(0.05)
        await other_request.commit()

    assert (await repeated).status_code == 200
    assert [item["name"] for item in await api.sessions()] == ["Practice"]


async def test_solve_can_be_saved_in_a_chosen_session(api: Api) -> None:
    [first] = await api.sessions()
    chosen = await api.create_session(" One-handed ")
    solve = await api.save(session_id=chosen["id"])
    default = await api.save()

    assert chosen["name"] == "One-handed"
    assert solve["session_id"] == chosen["id"]
    # Without a session the oldest one is used, not the newest.
    assert default["session_id"] == first["id"]
    assert await api.history(session_id=chosen["id"]) == [solve["id"]]
    # Newest first.
    assert [item["name"] for item in await api.sessions()] == [
        "One-handed",
        "Session 1",
    ]


async def test_a_session_belongs_to_one_cube(api: Api) -> None:
    [first] = await api.sessions()
    big = await api.create_session("Big", puzzle="CUBE_4")
    small = await api.create_session("Small", puzzle="CUBE_2")
    solve = await api.save(session_id=big["id"])
    usual = await api.save(solved_at="2026-12-22T13:00:00Z")

    assert (first["puzzle"], big["puzzle"]) == ("CUBE_3", "CUBE_4")
    assert await api.history(puzzle="CUBE_4") == [solve["id"]]
    assert await api.history(puzzle="CUBE_3") == [usual["id"]]
    assert await api.history(puzzle="CUBE_2") == []
    assert await api.history(puzzle="CUBE_2", session_id=big["id"]) == []
    assert await api.history() == [usual["id"], solve["id"]]

    # Its solves would be compared with those of another cube.
    path = f"{SESSIONS}/{small['id']}"
    changed = await api.patch(path, json={"name": "Tiny", "puzzle": "CUBE_4"})
    assert changed.status_code == 422
    assert [(item["name"], item["puzzle"]) for item in await api.sessions()] == [
        ("Small", "CUBE_2"),
        ("Big", "CUBE_4"),
        ("Session 1", "CUBE_3"),
    ]


async def test_a_solve_without_a_session_never_goes_to_another_cube(api: Api) -> None:
    [first] = await api.sessions()
    big = await api.create_session("Big", puzzle="CUBE_4")
    assert (await api.delete(f"{SESSIONS}/{first['id']}")).status_code == 204

    solve = await api.save()

    sessions = {item["id"]: item["puzzle"] for item in await api.sessions()}
    assert sessions == {big["id"]: "CUBE_4", solve["session_id"]: "CUBE_3"}


async def test_saving_in_a_missing_session_names_the_field(api: Api) -> None:
    response = await api.post(SOLVES, json=_body(session_id=str(uuid4())))

    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "session_id"
    assert await api.history() == []


async def test_history_is_filtered_sorted_and_paged(api: Api) -> None:
    times = [(30_000, "10:00"), (10_000, "11:00"), (20_000, "12:00")]
    slow, fast, middle = [
        (
            await api.save(
                duration_ms=duration, solved_at=f"2026-12-22T{clock}:00+00:00"
            )
        )["id"]
        for duration, clock in times
    ]

    assert await api.history() == [middle, fast, slow]
    assert await api.history(sort_order="asc") == [slow, fast, middle]
    assert await api.history(sort_by="duration_ms", sort_order="asc") == [
        fast,
        middle,
        slow,
    ]
    # Both limits are inclusive.
    limits = {"from": "2026-12-22T10:00:00Z", "to": "2026-12-22T11:00:00Z"}
    assert await api.history(**limits) == [fast, slow]
    response = await api.get(SOLVES, params={"limit": 1, "offset": 1})
    assert [item["id"] for item in response.json()["items"]] == [fast]
    assert response.json()["pagination"] == {"limit": 1, "offset": 1, "total": 3}


async def test_solves_of_a_local_day_are_counted(api: Api) -> None:
    # The last solve of 21 December, two of the 22nd and the first of the 23rd,
    # where the clocks are two hours ahead of UTC.
    _, first, last, _ = [
        (await api.save(solved_at=solved_at))["id"]
        for solved_at in (
            "2026-12-21T21:59:59.999Z",
            "2026-12-21T22:00:00Z",
            "2026-12-22T21:59:59.999Z",
            "2026-12-22T22:00:00Z",
        )
    ]

    day = {"from": "2026-12-22T00:00:00+02:00", "to": "2026-12-22T23:59:59.999+02:00"}
    response = await api.get(SOLVES, params={**day, "limit": 1})

    # The number alone would also be two if the offset were ignored.
    assert await api.history(**day) == [last, first]
    assert response.json()["pagination"]["total"] == 2


async def test_pages_do_not_repeat_solves_with_equal_values(api: Api) -> None:
    saved = {(await api.save())["id"] for _ in range(5)}

    pages = [
        await api.history(limit=1, offset=offset, sort_by="duration_ms")
        for offset in range(5)
    ]

    assert {solve_id for page in pages for solve_id in page} == saved


async def test_update_changes_only_the_penalty(api: Api) -> None:
    solve = await api.save(scramble="R U")
    path = f"{SOLVES}/{solve['id']}"

    penalised = (await api.patch(path, json={"penalty": "DNF"})).json()

    changed = {"penalty": "DNF", "updated_at": penalised["updated_at"]}
    assert penalised == solve | changed
    assert (await api.get(path)).json() == penalised


async def test_deleted_solve_is_gone(api: Api) -> None:
    solve, kept = await api.save(), await api.save()
    path = f"{SOLVES}/{solve['id']}"

    assert (await api.delete(path)).status_code == 204

    assert await api.history() == [kept["id"]]
    assert (await api.get(path)).status_code == 404
    assert (await api.delete(path)).status_code == 404


async def test_note_and_reconstruction_can_be_written_changed_and_removed(
    api: Api,
) -> None:
    solve = await api.save()
    assert (solve["note"], solve["reconstruction"]) == (None, None)
    path = f"{SOLVES}/{solve['id']}"

    async def change(**changes: str | None) -> tuple[str, str | None, str | None]:
        response = await api.patch(path, json=changes)
        assert response.status_code == 200
        body = response.json()
        assert body == (await api.get(path)).json()
        return body["penalty"], body["note"], body["reconstruction"]

    moves = "x2 // inspection\nU R U' R' // cross"
    assert await change(note=" Lost the cross ", reconstruction=moves) == (
        "NONE",
        "Lost the cross",
        moves,
    )
    assert await change(penalty="DNF") == ("DNF", "Lost the cross", moves)
    assert await change(note="Popped") == ("DNF", "Popped", moves)
    assert await change(reconstruction=None) == ("DNF", "Popped", None)
    assert await change(note=None) == ("DNF", None, None)


async def test_deleted_solve_can_be_saved_again_with_all_it_had(api: Api) -> None:
    more = {
        "step_ends_ms": [2_000, 9_000, 10_500],
        "note": "Full step",
        "reconstruction": "U R U' R'",
    }

    solve = await api.save(**more)

    assert {key: solve[key] for key in more} == more
    assert (await api.get(f"{SOLVES}/{solve['id']}")).json() == solve


async def test_steps_cannot_be_longer_than_the_solve(api: Api) -> None:
    for ends in ([2_000, 1_000], [2_000, 13_000]):
        body = _body(duration_ms=12_500, step_ends_ms=ends)
        assert (await api.post(SOLVES, json=body)).status_code == 422


async def test_session_can_be_renamed(api: Api) -> None:
    await api.save()
    [session] = await api.sessions()

    response = await api.patch(f"{SESSIONS}/{session['id']}", json={"name": "Warm-up"})

    assert response.status_code == 200
    assert response.json()["name"] == "Warm-up"
    assert response.json()["solve_count"] == 1
    assert await api.sessions() == [response.json()]


async def _folders(api: Api) -> dict[str, str | None]:
    return {item["name"]: item["folder"] for item in await api.sessions()}


async def test_session_can_be_put_into_a_folder(api: Api) -> None:
    session = await api.create_session("Round 1")
    assert session["folder"] is None
    path = f"{SESSIONS}/{session['id']}"

    moved = await api.patch(path, json={"folder": " Kyiv Open "})

    assert moved.status_code == 200
    assert (moved.json()["name"], moved.json()["folder"]) == ("Round 1", "Kyiv Open")
    renamed = await api.patch(path, json={"name": "Final"})
    assert (renamed.json()["name"], renamed.json()["folder"]) == ("Final", "Kyiv Open")
    taken_out = await api.patch(path, json={"folder": None})
    assert (taken_out.json()["name"], taken_out.json()["folder"]) == ("Final", None)


async def test_folder_is_renamed_joined_and_removed(api: Api) -> None:
    for name, folder in (("A", "Old"), ("B", "Old"), ("C", "Other"), ("D", None)):
        path = f"{SESSIONS}/{(await api.create_session(name))['id']}"
        assert (await api.patch(path, json={"folder": folder})).status_code == 200

    async def move(folder: str, to_folder: str | None) -> int:
        body = {"folder": folder, "to_folder": to_folder}
        return (await api.patch(FOLDERS, json=body)).status_code

    assert await move("Old", "New") == 204
    assert await _folders(api) == {"A": "New", "B": "New", "C": "Other", "D": None}
    assert await move("New", "Other") == 204
    assert await _folders(api) == {"A": "Other", "B": "Other", "C": "Other", "D": None}
    assert await move("Other", None) == 204
    assert set((await _folders(api)).values()) == {None}
    # It is gone with its last session.
    assert await move("Other", "Again") == 404


async def test_sessions_show_their_best_and_last_solve(api: Api) -> None:
    await api.save(duration_ms=12_000)
    # Faster, but not with the penalty.
    await api.save(
        duration_ms=11_000, penalty="PLUS_TWO", solved_at="2026-12-22T13:00:00Z"
    )
    dnfs = await api.create_session("Tests")
    await api.save(session_id=dnfs["id"], penalty="DNF")
    empty = await api.create_session("New")

    sessions = [
        (item["name"], item["solve_count"], item["best_ms"], item["last_solved_at"])
        for item in await api.sessions()
    ]

    assert sessions == [
        ("New", 0, None, None),
        ("Tests", 1, None, "2026-12-22T12:00:00Z"),
        ("Session 1", 2, 12_000, "2026-12-22T13:00:00Z"),
    ]
    assert (empty["best_ms"], empty["last_solved_at"]) == (None, None)


async def test_deleting_a_session_deletes_only_its_solves(api: Api) -> None:
    kept = await api.save()
    session = await api.create_session("Tests")
    await api.save(session_id=session["id"])

    assert (await api.delete(f"{SESSIONS}/{session['id']}")).status_code == 204

    assert await api.history() == [kept["id"]]
    missing = await api.delete(f"{SESSIONS}/{session['id']}")
    assert missing.status_code == 404


async def test_a_new_first_session_follows_the_last_deleted_one(api: Api) -> None:
    [old] = await api.sessions()
    await api.delete(f"{SESSIONS}/{old['id']}")

    [new] = await api.sessions()

    assert new["id"] != old["id"]
    assert new["name"] == "Session 1"


async def test_saving_while_the_session_is_deleted_leaves_no_error(api: Api) -> None:
    for _ in range(5):
        session = await api.create_session("Short-lived")
        saved, deleted = await asyncio.gather(
            api.post(SOLVES, json=_body(session_id=session["id"])),
            api.delete(f"{SESSIONS}/{session['id']}"),
        )

        # Saved first and then deleted with the session, or refused.
        assert saved.status_code in {201, 422}
        assert deleted.status_code == 204
    assert await api.history() == []


async def _import(api: Api, session_id: str, *solves: dict[str, Any]) -> int:
    response = await api.post(
        f"{SOLVES}/import", json={"session_id": session_id, "solves": list(solves)}
    )
    assert response.status_code == 200, response.text
    return response.json()["added"]


async def test_import_adds_the_solves_to_the_session(api: Api) -> None:
    session = await api.create_session("csTimer")

    added = await _import(
        api,
        session["id"],
        _body(solved_at="2020-05-01T10:00:00Z", scramble="R U R'", note="Easy cross"),
        _body(solved_at="2020-05-01T10:01:00Z", penalty="DNF"),
    )

    assert added == 2
    response = await api.get(SOLVES, params={"session_id": session["id"]})
    assert [
        (item["solved_at"], item["penalty"], item["scramble"], item["note"])
        for item in response.json()["items"]
    ] == [
        ("2020-05-01T10:01:00Z", "DNF", None, None),
        ("2020-05-01T10:00:00Z", "NONE", "R U R'", "Easy cross"),
    ]


async def test_import_leaves_out_what_the_user_already_has(api: Api) -> None:
    # Saved here to the millisecond, but written into the file in whole seconds.
    timed = await api.save(solved_at="2026-12-22T12:00:00.750Z", scramble="R U R'")
    await api.patch(f"{SOLVES}/{timed['id']}", json={"penalty": "PLUS_TWO"})
    session = await api.create_session("csTimer")
    known = _body(solved_at="2026-12-22T12:00:00Z", scramble="R U R'")
    others = [
        known | {"duration_ms": 12_501},
        known | {"solved_at": "2026-12-22T12:00:01Z"},
        known | {"scramble": "F2"},
    ]

    assert await _import(api, session["id"], known, *others) == 3
    assert await _import(api, session["id"], known, *others) == 0


async def test_import_compares_only_solves_of_the_same_cube(api: Api) -> None:
    small = await api.create_session("Small", puzzle="CUBE_2")
    big = await api.create_session("Big", puzzle="CUBE_4")
    # Solves without a date get the same ones in every session of a file.
    undated = _body(solved_at="2016-01-01T00:00:00Z", scramble=None)

    assert await _import(api, small["id"], undated) == 1
    assert await _import(api, big["id"], undated) == 1
    assert await _import(api, big["id"], undated) == 0


async def test_import_knows_a_solve_from_before_1970(api: Api) -> None:
    session = await api.create_session("csTimer")
    await _import(api, session["id"], _body(solved_at="1969-12-31T23:59:59.750Z"))

    again = _body(solved_at="1969-12-31T23:59:59Z")

    assert await _import(api, session["id"], again) == 0


async def test_import_keeps_solves_that_look_the_same(api: Api) -> None:
    session = await api.create_session("csTimer")

    assert await _import(api, session["id"], _body(), _body()) == 2
    assert await _import(api, session["id"], _body(), _body(), _body()) == 1
    assert len(await api.history(session_id=session["id"])) == 3


async def test_same_import_sent_twice_at_once_is_added_once(api: Api) -> None:
    session = await api.create_session("csTimer")
    solves = [_body(duration_ms=10_000 + number) for number in range(50)]

    added = await asyncio.gather(
        *(_import(api, session["id"], *solves) for _ in range(3))
    )

    assert sorted(added) == [0, 0, 50]


async def test_import_takes_a_thousand_solves_and_any_date(api: Api) -> None:
    session = await api.create_session("csTimer")
    solves = [_body(duration_ms=number) for number in range(998)]
    dates = ["0001-01-01T00:00:00Z", "9999-12-31T23:59:59.999Z"]

    added = await _import(
        api, session["id"], *solves, *(_body(solved_at=date) for date in dates)
    )

    assert added == 1_000


async def test_import_into_a_missing_session_names_the_field(api: Api) -> None:
    response = await api.post(
        f"{SOLVES}/import", json={"session_id": str(uuid4()), "solves": [_body()]}
    )

    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "session_id"


async def test_another_users_data_looks_missing(api: Api) -> None:
    solve = await api.save(scramble="R U")
    await api.patch(f"{SESSIONS}/{solve['session_id']}", json={"folder": "Mine"})
    solve_path = f"{SOLVES}/{solve['id']}"
    session_path = f"{SESSIONS}/{solve['session_id']}"
    owner, api.user = api.user, api.other_user

    for response in (
        await api.get(solve_path),
        await api.patch(solve_path, json={"penalty": "DNF"}),
        await api.delete(solve_path),
        await api.patch(session_path, json={"name": "Mine"}),
        await api.delete(session_path),
        await api.patch(FOLDERS, json={"folder": "Mine", "to_folder": None}),
    ):
        assert response.status_code == 404
    assert await api.history() == []
    assert await api.history(session_id=solve["session_id"]) == []
    foreign_session = await api.post(SOLVES, json=_body(session_id=solve["session_id"]))
    assert foreign_session.status_code == 422
    foreign_import = await api.post(
        f"{SOLVES}/import",
        json={"session_id": solve["session_id"], "solves": [_body()]},
    )
    assert foreign_import.status_code == 422
    # The id is taken, but nothing of the other solve is shown.
    foreign_id = await api.post(SOLVES, json=_body(id=solve["id"]))
    assert foreign_id.status_code == 409
    assert "scramble" not in foreign_id.text

    api.user = owner
    assert (await api.get(solve_path)).json() == solve


async def test_nul_characters_are_a_validation_error(api: Api) -> None:
    for response in (
        await api.post(SOLVES, json=_body(scramble="R\x00U")),
        await api.post(SESSIONS, json={"name": "a\x00b"}),
    ):
        assert response.status_code == 422


async def test_database_keeps_solves_in_their_owners_sessions(
    api: Api, isolated_session_factory: Sessions
) -> None:
    solve = await api.save()

    with pytest.raises(IntegrityError):
        async with isolated_session_factory.begin() as session:
            session.add(
                SolveModel(
                    id=uuid4(),
                    user_id=api.other_user.value,
                    session_id=solve["session_id"],
                    duration_ms=1,
                    penalty="NONE",
                    solved_at=NOW,
                    created_at=NOW,
                    updated_at=NOW,
                )
            )


async def test_deleting_the_account_deletes_sessions_and_solves(
    api: Api, isolated_session_factory: Sessions
) -> None:
    await api.save()

    async with isolated_session_factory.begin() as session:
        await session.execute(delete(UserModel).where(UserModel.id == api.user.value))

    async with isolated_session_factory() as session:
        for model in (SolveModel, SolveSessionModel):
            left = await session.scalar(
                select(func.count())
                .select_from(model)
                .where(model.user_id == api.user.value)
            )
            assert left == 0
