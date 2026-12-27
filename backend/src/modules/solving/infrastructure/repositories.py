from collections.abc import AsyncIterator, Sequence
from datetime import datetime
from itertools import groupby
from operator import itemgetter
from typing import Any
from uuid import UUID

from sqlalchemy import (
    ColumnElement,
    DateTime,
    Select,
    case,
    cast,
    delete,
    func,
    or_,
    select,
    true,
    tuple_,
)
from sqlalchemy.dialects.postgresql import ARRAY, aggregate_order_by, insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.infrastructure.database.weeks import count_by_week
from src.modules.solving.domain import (
    PLUS_TWO_MS,
    FastestSolve,
    Penalty,
    Puzzle,
    SessionSummary,
    SessionTimes,
    Solve,
    SolveFilter,
    SolveGroup,
    SolveMilestones,
    SolvePeriod,
    SolveSession,
    SolveSort,
    SolveSource,
    SolveSummary,
    SortOrder,
)
from src.modules.solving.infrastructure.models import SolveModel, SolveSessionModel
from src.shared.domain import UserId, WeekCount

# The time that counts, with the penalty. A DNF has none.
_RESULT_MS = case(
    (SolveModel.penalty == Penalty.DNF.value, None),
    (
        SolveModel.penalty == Penalty.PLUS_TWO.value,
        SolveModel.duration_ms + PLUS_TWO_MS,
    ),
    else_=SolveModel.duration_ms,
)
# How many solves are fetched and handed on at a time.
_TIMES_PART = 1_000


class SqlAlchemySolveRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_solves(
        self,
        user_id: UserId,
        solve_filter: SolveFilter,
        *,
        sort_by: SolveSort,
        sort_order: SortOrder,
        limit: int,
        offset: int,
    ) -> list[Solve]:
        column = {
            SolveSort.SOLVED_AT: SolveModel.solved_at,
            SolveSort.DURATION_MS: SolveModel.duration_ms,
        }[sort_by]
        # Equal values need a fixed order too, or a solve could appear on two
        # pages and another on none.
        columns = (column, SolveModel.id)
        models = await self._session.scalars(
            select(SolveModel)
            .where(*_conditions(user_id, solve_filter))
            .order_by(
                *(
                    item.desc() if sort_order is SortOrder.DESC else item.asc()
                    for item in columns
                )
            )
            .limit(limit)
            .offset(offset)
        )
        return [_solve_from_model(model) for model in models]

    async def count_solves(self, user_id: UserId, solve_filter: SolveFilter) -> int:
        count = await self._session.scalar(
            select(func.count())
            .select_from(SolveModel)
            .where(*_conditions(user_id, solve_filter))
        )
        return count or 0

    async def get(self, user_id: UserId, solve_id: UUID) -> Solve | None:
        model = await self._session.scalar(_owned_solve(user_id, solve_id))
        return _solve_from_model(model) if model is not None else None

    async def get_for_update(self, user_id: UserId, solve_id: UUID) -> Solve | None:
        # populate_existing: without it a copy of the row read earlier in this
        # session would be returned instead of the state read under the lock.
        model = await self._session.scalar(
            _owned_solve(user_id, solve_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        return _solve_from_model(model) if model is not None else None

    async def add(self, solve: Solve) -> bool:
        # ON CONFLICT tells a taken id apart from every other integrity error.
        # If the other INSERT is not committed yet, this one waits for it.
        inserted = await self._session.scalar(
            insert(SolveModel)
            .values(_values_of(solve))
            .on_conflict_do_nothing(index_elements=[SolveModel.id])
            .returning(SolveModel.id)
        )
        return inserted is not None

    async def add_all(self, solves: Sequence[Solve]) -> None:
        if solves:
            await self._session.execute(
                insert(SolveModel), [_values_of(solve) for solve in solves]
            )

    async def list_like(
        self, user_id: UserId, puzzle: Puzzle, solves: Sequence[Solve]
    ) -> list[Solve]:
        if not solves:
            return []
        times = [solve.solved_at for solve in solves]
        models = await self._session.scalars(
            select(SolveModel).where(
                *_conditions(user_id, SolveFilter(puzzle=puzzle)),
                SolveModel.solved_at.between(
                    min(times).replace(microsecond=0),
                    max(times).replace(microsecond=999_999),
                ),
                SolveModel.duration_ms.in_({solve.duration_ms for solve in solves}),
            )
        )
        return [_solve_from_model(model) for model in models]

    async def update(self, solve: Solve) -> None:
        model = await self._session.get(SolveModel, solve.id)
        if model is None:
            return
        # Only what SolveChanges has.
        model.penalty = solve.penalty.value
        model.note = solve.note
        model.reconstruction = solve.reconstruction
        model.updated_at = solve.updated_at
        await self._session.flush()

    async def delete(self, user_id: UserId, solve_id: UUID) -> bool:
        deleted = await self._session.scalar(
            delete(SolveModel)
            .where(SolveModel.id == solve_id, SolveModel.user_id == user_id.value)
            .returning(SolveModel.id)
        )
        return deleted is not None


class SqlAlchemySolveResultRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def summarize(self, user_id: UserId, source: SolveSource) -> SolveSummary:
        conditions = _conditions(user_id, _filter_of(source))
        totals = (
            select(
                func.count().label("solve_count"),
                func.count(_RESULT_MS).label("timed_count"),
                func.coalesce(func.sum(_RESULT_MS), 0).label("total_ms"),
            )
            .where(*conditions)
            .subquery()
        )
        fastest = (
            select(SolveModel.id, _RESULT_MS.label("time_ms"), SolveModel.solved_at)
            .where(*conditions, SolveModel.penalty != Penalty.DNF.value)
            # Of equally fast solves, the one that was there first.
            .order_by(_RESULT_MS, SolveModel.solved_at, SolveModel.id)
            .limit(1)
            .subquery()
        )
        # One statement, so that both parts see the same solves.
        row = (
            await self._session.execute(
                select(totals, fastest).select_from(
                    totals.outerjoin(fastest, true()),
                )
            )
        ).one()
        return SolveSummary(
            solve_count=row.solve_count,
            dnf_count=row.solve_count - row.timed_count,
            total_ms=int(row.total_ms),
            fastest=FastestSolve(
                solve_id=row.id, time_ms=row.time_ms, solved_at=row.solved_at
            )
            if row.id is not None
            else None,
        )

    async def summarize_groups(
        self,
        user_id: UserId,
        source: SolveSource,
        *,
        max_groups: int,
        last_times: int,
    ) -> list[SolveGroup]:
        order = (SolveModel.solved_at, SolveModel.id)
        solves = (
            select(
                SolveModel.id,
                SolveModel.session_id,
                SolveModel.solved_at,
                _RESULT_MS.label("result_ms"),
                (func.row_number().over(order_by=order) - 1).label("position"),
                func.count().over().label("solve_count"),
            )
            .where(*_conditions(user_id, _filter_of(source)))
            .subquery()
        )
        # Rounded up. Both divisions are integer divisions.
        group_size = (solves.c.solve_count + max_groups - 1) // max_groups
        number = solves.c.position + 1
        is_last = or_(number % group_size == 0, number == solves.c.solve_count)
        groups = (
            select(
                func.min(solves.c.position).label("position"),
                func.min(solves.c.solved_at).label("first_solved_at"),
                func.max(solves.c.solved_at).label("last_solved_at"),
                func.count().label("solve_count"),
                func.count(solves.c.result_ms).label("timed_count"),
                func.coalesce(func.sum(solves.c.result_ms), 0).label("total_ms"),
                func.min(solves.c.result_ms).label("fastest_ms"),
                # Of the one that is the last. There is no max() for a UUID.
                func.array_agg(solves.c.id).filter(is_last).label("last_ids"),
                func.array_agg(solves.c.session_id)
                .filter(is_last)
                .label("last_session_ids"),
            )
            .group_by(solves.c.position // group_size)
            .subquery()
        )
        # Looked up for the few groups instead of for every solve.
        last = (
            select(_RESULT_MS.label("result_ms"), *order)
            .where(
                SolveModel.session_id == groups.c.last_session_ids[1],
                tuple_(*order) <= tuple_(groups.c.last_solved_at, groups.c.last_ids[1]),
            )
            .order_by(*(column.desc() for column in order))
            .limit(last_times)
            .correlate(groups)
            .subquery()
        )
        last_times_ms = select(
            func.array_agg(
                aggregate_order_by(last.c.result_ms, last.c.solved_at, last.c.id)
            )
        ).scalar_subquery()
        rows = await self._session.execute(
            select(groups, last_times_ms.label("last_times_ms")).order_by(
                groups.c.position
            )
        )
        return [
            SolveGroup(
                first_solved_at=row.first_solved_at,
                last_solved_at=row.last_solved_at,
                solve_count=row.solve_count,
                dnf_count=row.solve_count - row.timed_count,
                total_ms=int(row.total_ms),
                fastest_ms=row.fastest_ms,
                last_times_ms=row.last_times_ms,
            )
            for row in rows
        ]

    async def find_milestones(
        self, user_id: UserId, *, counts: Sequence[int], limits_ms: Sequence[int]
    ) -> SolveMilestones:
        solves = (
            select(
                SolveModel.solved_at,
                case(
                    (SolveSessionModel.puzzle == Puzzle.CUBE_3.value, _RESULT_MS)
                ).label("result_ms"),
                func.row_number()
                .over(order_by=(SolveModel.solved_at, SolveModel.id))
                .label("number"),
            )
            .join(SolveSessionModel, SolveSessionModel.id == SolveModel.session_id)
            .where(*_conditions(user_id, SolveFilter()))
            .subquery()
        )
        first_solved_at = func.min(solves.c.solved_at)
        # One statement, so that every part sees the same solves.
        row = (
            await self._session.execute(
                select(
                    func.count(),
                    func.min(solves.c.result_ms),
                    *(
                        first_solved_at.filter(solves.c.number == count)
                        for count in counts
                    ),
                    *(
                        first_solved_at.filter(solves.c.result_ms < limit_ms)
                        for limit_ms in limits_ms
                    ),
                )
            )
        ).one()
        solve_count, best_ms, *times = row
        reached, beaten = times[: len(counts)], times[len(counts) :]
        return SolveMilestones(
            solve_count=solve_count,
            best_ms=best_ms,
            reached_at=_without_none(counts, reached),
            beaten_at=_without_none(limits_ms, beaten),
        )

    async def count_by_week(
        self, user_id: UserId, *, since: datetime, numbers: Sequence[int]
    ) -> list[WeekCount]:
        solves = (
            select(SolveModel.solved_at.label("moment"))
            .where(SolveModel.user_id == user_id.value, SolveModel.solved_at >= since)
            .subquery()
        )
        return await count_by_week(self._session, solves, numbers)

    async def count_days_by_week(
        self, user_id: UserId, *, since: datetime, numbers: Sequence[int]
    ) -> list[WeekCount]:
        solves = (
            select(
                SolveModel.solved_at,
                func.date_trunc("day", SolveModel.solved_at, "UTC").label("day"),
            )
            .where(SolveModel.user_id == user_id.value, SolveModel.solved_at >= since)
            .subquery()
        )
        days = (
            select(func.min(solves.c.solved_at).label("moment"))
            .group_by(solves.c.day)
            .subquery()
        )
        return await count_by_week(self._session, days, numbers)

    async def newest_times(
        self, user_id: UserId, source: SolveSource, *, limit: int
    ) -> AsyncIterator[SessionTimes]:
        newest = (
            select(
                SolveModel.session_id,
                SolveModel.solved_at,
                SolveModel.id,
                _RESULT_MS.label("result_ms"),
            )
            .where(*_conditions(user_id, _filter_of(source)))
            .order_by(SolveModel.solved_at.desc(), SolveModel.id.desc())
            .limit(limit)
            .subquery()
        )
        # The newest solve of the session, which decides the place of all of them.
        in_session: dict[str, Any] = {
            "partition_by": newest.c.session_id,
            "order_by": (newest.c.solved_at.desc(), newest.c.id.desc()),
        }
        session_newest = func.first_value(newest.c.solved_at).over(**in_session)
        session_newest_id = func.first_value(newest.c.id).over(**in_session)
        # Streamed through a cursor: the parts belong to one statement and thus
        # to one state of the history, and only one part is in memory.
        result = await self._session.stream(
            select(
                newest.c.session_id, newest.c.result_ms, newest.c.solved_at
            ).order_by(
                session_newest.desc(),
                session_newest_id.desc(),
                newest.c.solved_at.desc(),
                newest.c.id.desc(),
            ),
            execution_options={"yield_per": _TIMES_PART},
        )
        async for rows in result.partitions():
            for solve_session_id, part in groupby(rows, key=itemgetter(0)):
                solves = list(part)
                yield SessionTimes(
                    session_id=solve_session_id,
                    times_ms=[row.result_ms for row in solves],
                    solved_at=[row.solved_at for row in solves],
                )

    async def summarize_periods(
        self, user_id: UserId, source: SolveSource, *, starts: Sequence[datetime]
    ) -> list[SolvePeriod]:
        # The number of the last period that has begun by then, counted from 1.
        number = func.width_bucket(
            SolveModel.solved_at, cast(starts, ARRAY(DateTime(timezone=True)))
        ).label("number")
        rows = await self._session.execute(
            select(
                number,
                func.count().label("solve_count"),
                func.count(_RESULT_MS).label("timed_count"),
                func.coalesce(func.sum(_RESULT_MS), 0).label("total_ms"),
                func.min(_RESULT_MS).label("fastest_ms"),
            )
            .where(
                *_conditions(user_id, _filter_of(source)),
                SolveModel.solved_at >= starts[0],
            )
            # By its name, because PostgreSQL cannot see that the parameter in the
            # expression is the same one again.
            .group_by("number")
            .order_by(number.desc())
        )
        return [
            SolvePeriod(
                starts_at=starts[row.number - 1],
                solve_count=row.solve_count,
                dnf_count=row.solve_count - row.timed_count,
                total_ms=int(row.total_ms),
                fastest_ms=row.fastest_ms,
            )
            for row in rows
        ]

    async def newest_step_times(
        self, user_id: UserId, source: SolveSource, *, limit: int
    ) -> list[tuple[int, ...]]:
        with_steps = (
            select(SolveModel)
            .where(
                *_conditions(user_id, _filter_of(source)),
                SolveModel.step_ends_ms.is_not(None),
                SolveModel.penalty != Penalty.DNF.value,
            )
            .order_by(SolveModel.solved_at.desc(), SolveModel.id.desc())
        )
        step_count = func.cardinality(SolveModel.step_ends_ms)
        newest = with_steps.with_only_columns(step_count).limit(1).scalar_subquery()
        models = await self._session.scalars(
            with_steps.where(step_count == newest).limit(limit)
        )
        solves = map(_solve_from_model, models)
        return [solve.step_times_ms for solve in solves if solve.step_times_ms]


class SqlAlchemySolveSessionRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_sessions(
        self, user_id: UserId, *, limit: int, offset: int
    ) -> list[SolveSession]:
        models = await self._session.scalars(
            select(SolveSessionModel)
            .where(SolveSessionModel.user_id == user_id.value)
            .order_by(SolveSessionModel.created_at.desc(), SolveSessionModel.id.desc())
            .limit(limit)
            .offset(offset)
        )
        return [_session_from_model(model) for model in models]

    async def count_sessions(self, user_id: UserId) -> int:
        count = await self._session.scalar(
            select(func.count())
            .select_from(SolveSessionModel)
            .where(SolveSessionModel.user_id == user_id.value)
        )
        return count or 0

    async def summarize(
        self, session_ids: Sequence[UUID]
    ) -> dict[UUID, SessionSummary]:
        rows = await self._session.execute(
            select(
                SolveModel.session_id,
                func.count().label("solve_count"),
                func.min(_RESULT_MS).label("best_ms"),
                func.max(SolveModel.solved_at).label("last_solved_at"),
            )
            .where(SolveModel.session_id.in_(session_ids))
            .group_by(SolveModel.session_id)
        )
        return {
            row.session_id: SessionSummary(
                solve_count=row.solve_count,
                best_ms=row.best_ms,
                last_solved_at=row.last_solved_at,
            )
            for row in rows
        }

    async def get_for_solve(
        self, user_id: UserId, session_id: UUID
    ) -> SolveSession | None:
        # FOR KEY SHARE is the lock the solve's foreign key takes as well. It
        # holds off a deletion, but not other solves or a rename.
        model = await self._session.scalar(
            _owned_session(user_id, session_id).with_for_update(
                read=True, key_share=True
            )
        )
        return _session_from_model(model) if model is not None else None

    async def get_oldest_for_solve(
        self, user_id: UserId, puzzle: Puzzle | None
    ) -> SolveSession | None:
        statement = (
            select(SolveSessionModel)
            .where(SolveSessionModel.user_id == user_id.value)
            .order_by(SolveSessionModel.created_at, SolveSessionModel.id)
            .limit(1)
            .with_for_update(read=True, key_share=True)
        )
        if puzzle is not None:
            statement = statement.where(SolveSessionModel.puzzle == puzzle.value)
        model = await self._session.scalar(statement)
        return _session_from_model(model) if model is not None else None

    async def get_for_update(
        self, user_id: UserId, session_id: UUID
    ) -> SolveSession | None:
        # populate_existing: see SqlAlchemySolveRepository.get_for_update.
        # key_share: a rename does not have to wait for solves being saved.
        model = await self._session.scalar(
            _owned_session(user_id, session_id)
            .with_for_update(key_share=True)
            .execution_options(populate_existing=True)
        )
        return _session_from_model(model) if model is not None else None

    async def lock_first_session(self, user_id: UserId) -> None:
        # There is no row to lock yet, and the user's own row belongs to
        # Identity. PostgreSQL releases this lock when the transaction ends.
        await self._session.execute(
            select(
                func.pg_advisory_xact_lock(
                    func.hashtextextended(f"solving_sessions:{user_id}", 0)
                )
            )
        )

    async def add(self, session: SolveSession) -> None:
        self._session.add(
            SolveSessionModel(
                id=session.id,
                user_id=session.user_id.value,
                name=session.name,
                folder=session.folder,
                puzzle=session.puzzle.value,
                created_at=session.created_at,
                updated_at=session.updated_at,
            )
        )
        # Solves are inserted with a plain statement right after this.
        await self._session.flush()

    async def update(self, session: SolveSession) -> None:
        model = await self._session.get(SolveSessionModel, session.id)
        if model is None:
            return
        model.name = session.name
        model.folder = session.folder
        model.updated_at = session.updated_at
        await self._session.flush()

    async def list_in_folder(self, user_id: UserId, folder: str) -> list[SolveSession]:
        models = await self._session.scalars(
            select(SolveSessionModel)
            .where(
                SolveSessionModel.user_id == user_id.value,
                SolveSessionModel.folder == folder,
            )
            # Always in the same order, so that two requests cannot wait for
            # each other.
            .order_by(SolveSessionModel.id)
            .with_for_update(key_share=True)
            .execution_options(populate_existing=True)
        )
        return [_session_from_model(model) for model in models]

    async def delete(self, user_id: UserId, session_id: UUID) -> bool:
        # The foreign key deletes the solves.
        deleted = await self._session.scalar(
            delete(SolveSessionModel)
            .where(
                SolveSessionModel.id == session_id,
                SolveSessionModel.user_id == user_id.value,
            )
            .returning(SolveSessionModel.id)
        )
        return deleted is not None


def _without_none(
    keys: Sequence[int], times: Sequence[datetime | None]
) -> dict[int, datetime]:
    return {
        key: time for key, time in zip(keys, times, strict=True) if time is not None
    }


def _filter_of(source: SolveSource) -> SolveFilter:
    if isinstance(source, Puzzle):
        return SolveFilter(puzzle=source)
    return SolveFilter(session_id=source)


def _conditions(
    user_id: UserId, solve_filter: SolveFilter
) -> list[ColumnElement[bool]]:
    conditions = [SolveModel.user_id == user_id.value]
    if solve_filter.session_id is not None:
        conditions.append(SolveModel.session_id == solve_filter.session_id)
    if solve_filter.puzzle is not None:
        conditions.append(
            SolveModel.session_id.in_(
                select(SolveSessionModel.id).where(
                    SolveSessionModel.user_id == user_id.value,
                    SolveSessionModel.puzzle == solve_filter.puzzle.value,
                )
            )
        )
    if solve_filter.solved_from is not None:
        conditions.append(SolveModel.solved_at >= solve_filter.solved_from)
    if solve_filter.solved_to is not None:
        conditions.append(SolveModel.solved_at <= solve_filter.solved_to)
    return conditions


def _owned_solve(user_id: UserId, solve_id: UUID) -> Select[SolveModel]:
    return select(SolveModel).where(
        SolveModel.id == solve_id, SolveModel.user_id == user_id.value
    )


def _owned_session(user_id: UserId, session_id: UUID) -> Select[SolveSessionModel]:
    return select(SolveSessionModel).where(
        SolveSessionModel.id == session_id,
        SolveSessionModel.user_id == user_id.value,
    )


def _values_of(solve: Solve) -> dict[str, Any]:
    return {
        "id": solve.id,
        "user_id": solve.user_id.value,
        "session_id": solve.session_id,
        "duration_ms": solve.duration_ms,
        "step_ends_ms": solve.step_ends_ms and list(solve.step_ends_ms),
        "penalty": solve.penalty.value,
        "scramble": solve.scramble,
        "note": solve.note,
        "reconstruction": solve.reconstruction,
        "solved_at": solve.solved_at,
        "created_at": solve.created_at,
        "updated_at": solve.updated_at,
    }


def _solve_from_model(model: SolveModel) -> Solve:
    return Solve(
        id=model.id,
        user_id=UserId(model.user_id),
        session_id=model.session_id,
        duration_ms=model.duration_ms,
        step_ends_ms=None if model.step_ends_ms is None else tuple(model.step_ends_ms),
        penalty=Penalty(model.penalty),
        scramble=model.scramble,
        note=model.note,
        reconstruction=model.reconstruction,
        solved_at=model.solved_at,
        created_at=model.created_at,
        updated_at=model.updated_at,
    )


def _session_from_model(model: SolveSessionModel) -> SolveSession:
    return SolveSession(
        id=model.id,
        user_id=UserId(model.user_id),
        name=model.name,
        folder=model.folder,
        puzzle=Puzzle(model.puzzle),
        created_at=model.created_at,
        updated_at=model.updated_at,
    )
