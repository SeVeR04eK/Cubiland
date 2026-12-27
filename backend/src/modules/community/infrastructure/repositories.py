from collections.abc import Collection, Sequence
from datetime import date, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import (
    ColumnElement,
    Row,
    Select,
    Subquery,
    delete,
    func,
    select,
    tuple_,
    update,
)
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.community.domain import (
    Board,
    Competition,
    CompetitionEntry,
    CompetitionSolve,
    CubeState,
    Message,
    Pieces,
    Place,
    PlacedEntry,
    Report,
    ReportedMessage,
    Room,
    Standing,
)
from src.modules.community.infrastructure.models import (
    CompetitionEntryModel,
    CompetitionModel,
    FriendLinkModel,
    FriendModel,
    MessageModel,
    ReportModel,
    StandingModel,
)
from src.modules.solving.domain import Penalty
from src.shared.domain import UserId


class SqlAlchemyReportRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def put(self, report: Report) -> None:
        content = {"text": report.text, "created_at": report.created_at}
        await self._session.execute(
            insert(ReportModel)
            .values(
                id=report.id,
                reporter_id=report.reporter_id.value,
                reported_id=report.reported_id.value,
                message_id=report.message.id if report.message else None,
                message_text=report.message.text if report.message else None,
                **content,
            )
            .on_conflict_do_update(
                constraint="uq_community_reports_reporter_reported_message",
                set_=content,
            )
        )

    async def list_all(self) -> list[Report]:
        models = await self._session.scalars(
            select(ReportModel).order_by(ReportModel.created_at, ReportModel.id)
        )
        return [_report_from_model(model) for model in models]

    async def delete(self, report_id: UUID) -> bool:
        deleted = await self._session.scalar(
            delete(ReportModel)
            .where(ReportModel.id == report_id)
            .returning(ReportModel.id)
        )
        return deleted is not None

    async def delete_about(self, user_id: UserId) -> None:
        await self._session.execute(
            delete(ReportModel).where(ReportModel.reported_id == user_id.value)
        )

    async def delete_about_message(self, message_id: UUID) -> None:
        await self._session.execute(
            delete(ReportModel).where(ReportModel.message_id == message_id)
        )


def _report_from_model(model: ReportModel) -> Report:
    message = None
    if model.message_id is not None and model.message_text is not None:
        message = ReportedMessage(id=model.message_id, text=model.message_text)
    return Report(
        id=model.id,
        reporter_id=UserId(model.reporter_id),
        reported_id=UserId(model.reported_id),
        text=model.text,
        created_at=model.created_at,
        message=message,
    )


class SqlAlchemyMessageRepository:
    """``visible_users`` selects the ids of those whose profile others see."""

    def __init__(self, session: AsyncSession, visible_users: Select[UUID]) -> None:
        self._session = session
        self._visible_users = visible_users

    async def list_newest(
        self, room: Room, *, limit: int, offset: int
    ) -> list[Message]:
        models = await self._session.scalars(
            select(MessageModel)
            .where(*self._seen_in(room))
            .order_by(MessageModel.created_at.desc(), MessageModel.id.desc())
            .limit(limit)
            .offset(offset)
        )
        return [_message_from_model(model) for model in models]

    async def count(self, room: Room) -> int:
        count = await self._session.scalar(
            select(func.count()).select_from(MessageModel).where(*self._seen_in(room))
        )
        return count or 0

    async def get(self, message_id: UUID) -> Message | None:
        model = await self._session.scalar(
            select(MessageModel).where(
                MessageModel.id == message_id,
                MessageModel.author_id.in_(self._visible_users),
            )
        )
        return None if model is None else _message_from_model(model)

    async def add(self, message: Message) -> None:
        self._session.add(
            MessageModel(
                id=message.id,
                room=message.room.value,
                author_id=message.author_id.value,
                text=message.text,
                created_at=message.created_at,
            )
        )
        await self._session.flush()

    async def delete(self, message_id: UUID) -> None:
        await self._session.execute(
            delete(MessageModel).where(MessageModel.id == message_id)
        )

    async def delete_before(self, moment: datetime) -> int:
        deleted = await self._session.scalars(
            delete(MessageModel)
            .where(MessageModel.created_at < moment)
            .returning(MessageModel.id)
        )
        return len(deleted.all())

    def _seen_in(self, room: Room) -> tuple[ColumnElement[bool], ...]:
        return (
            MessageModel.room == room.value,
            MessageModel.author_id.in_(self._visible_users),
        )


def _message_from_model(model: MessageModel) -> Message:
    return Message(
        id=model.id,
        room=Room(model.room),
        author_id=UserId(model.author_id),
        text=model.text,
        created_at=model.created_at,
    )


class SqlAlchemyStandingRepository:
    """``visible_users`` selects the ids of those whose profile others see."""

    def __init__(self, session: AsyncSession, visible_users: Select[UUID]) -> None:
        self._session = session
        self._visible_users = visible_users

    async def list_competitors(self) -> list[UserId]:
        competitors = self._visible_users.union(select(FriendModel.user_id))
        return [UserId(user_id) for user_id in await self._session.scalars(competitors)]

    async def replace(self, user_id: UserId, standings: Sequence[Standing]) -> None:
        await self._session.execute(
            delete(StandingModel).where(
                StandingModel.user_id == user_id.value,
                StandingModel.board.not_in([item.board.value for item in standings]),
            )
        )
        if not standings:
            return
        statement = insert(StandingModel)
        # The task and the user can renew them at the same time.
        await self._session.execute(
            statement.on_conflict_do_update(
                index_elements=[StandingModel.user_id, StandingModel.board],
                set_={"value": statement.excluded.value},
            ),
            [
                {
                    "user_id": user_id.value,
                    "board": item.board.value,
                    "value": item.value,
                }
                for item in standings
            ],
        )

    async def delete_of_others(self) -> None:
        await self._session.execute(
            delete(StandingModel).where(
                StandingModel.user_id.not_in(self._visible_users),
                StandingModel.user_id.not_in(select(FriendModel.user_id)),
            )
        )

    async def list_of(self, user_ids: Collection[UserId]) -> list[Standing]:
        models = await self._session.scalars(
            select(StandingModel).where(
                StandingModel.user_id.in_([user_id.value for user_id in user_ids])
            )
        )
        return [
            Standing(
                user_id=UserId(model.user_id),
                board=Board(model.board),
                value=model.value,
            )
            for model in models
        ]

    async def list_top(self, board: Board, limit: int) -> list[Place]:
        places = self._places(board)
        rows = await self._session.execute(
            select(places).order_by(places.c.number, places.c.user_id).limit(limit)
        )
        return [_place(board, row) for row in rows]

    async def get_place(self, user_id: UserId, board: Board) -> Place | None:
        places = self._places(board)
        row = (
            await self._session.execute(
                select(places).where(places.c.user_id == user_id.value)
            )
        ).one_or_none()
        return None if row is None else _place(board, row)

    def _places(self, board: Board) -> Subquery:
        value = StandingModel.value
        best_first = value.desc() if board is Board.STARS else value
        return (
            select(
                func.rank().over(order_by=best_first).label("number"),
                StandingModel.user_id,
                value,
            )
            .where(
                StandingModel.board == board.value,
                StandingModel.user_id.in_(self._visible_users),
            )
            .subquery()
        )


def _place(board: Board, row: Row[*tuple[Any, ...]]) -> Place:
    return Place(
        number=row.number,
        standing=Standing(user_id=UserId(row.user_id), board=board, value=row.value),
    )


class SqlAlchemyCompetitionRepository:
    """``visible_users`` selects the ids of those whose profile others see."""

    def __init__(self, session: AsyncSession, visible_users: Select[UUID]) -> None:
        self._session = session
        self._visible_users = visible_users

    async def get(self, week: date) -> Competition | None:
        cubes = await self._session.scalar(
            select(CompetitionModel.cubes).where(CompetitionModel.week == week)
        )
        if cubes is None:
            return None
        return Competition(week=week, cubes=tuple(map(_cube_from_json, cubes)))

    async def add(self, competition: Competition) -> None:
        await self._session.execute(
            insert(CompetitionModel)
            .values(
                week=competition.week,
                cubes=[_cube_to_json(cube) for cube in competition.cubes],
            )
            .on_conflict_do_nothing()
        )

    async def get_entry(self, user_id: UserId, week: date) -> CompetitionEntry:
        model = await self._session.scalar(_entry_of(user_id, week))
        if model is None:
            return CompetitionEntry(user_id=user_id, week=week)
        return _entry_from_model(model)

    async def get_entry_for_update(
        self, user_id: UserId, week: date
    ) -> CompetitionEntry:
        # There has to be a row to wait for, also before the first solve.
        await self._session.execute(
            insert(CompetitionEntryModel)
            .values(user_id=user_id.value, week=week, durations_ms=[], penalties=[])
            .on_conflict_do_nothing()
        )
        model = (
            await self._session.scalars(_entry_of(user_id, week).with_for_update())
        ).one()
        return _entry_from_model(model)

    async def update_entry(self, entry: CompetitionEntry) -> None:
        average = entry.average
        await self._session.execute(
            update(CompetitionEntryModel)
            .where(
                CompetitionEntryModel.user_id == entry.user_id.value,
                CompetitionEntryModel.week == entry.week,
            )
            .values(
                durations_ms=[solve.duration_ms for solve in entry.solves],
                penalties=[solve.penalty.value for solve in entry.solves],
                finished_at=entry.finished_at,
                average_ms=average.time_ms if average else None,
                best_ms=entry.best_ms if entry.finished_at else None,
            )
        )

    async def list_top(self, week: date, limit: int) -> list[PlacedEntry]:
        places = self._places(week)
        rows = await self._session.execute(
            select(places.c.place, CompetitionEntryModel)
            .join(
                CompetitionEntryModel,
                (CompetitionEntryModel.user_id == places.c.user_id)
                & (CompetitionEntryModel.week == week),
            )
            # Of those who share a place, the first to finish.
            .order_by(places.c.place, CompetitionEntryModel.finished_at)
            .limit(limit)
        )
        return [
            PlacedEntry(
                place=row.place, entry=_entry_from_model(row.CompetitionEntryModel)
            )
            for row in rows
        ]

    async def get_place(self, user_id: UserId, week: date) -> int | None:
        places = self._places(week)
        return await self._session.scalar(
            select(places.c.place).where(places.c.user_id == user_id.value)
        )

    def _places(self, week: date) -> Subquery:
        best_first = (
            CompetitionEntryModel.average_ms.asc().nulls_last(),
            CompetitionEntryModel.best_ms.asc().nulls_last(),
        )
        return (
            select(
                CompetitionEntryModel.user_id,
                func.rank().over(order_by=best_first).label("place"),
            )
            .where(
                CompetitionEntryModel.week == week,
                CompetitionEntryModel.finished_at.is_not(None),
                CompetitionEntryModel.user_id.in_(self._visible_users),
            )
            .subquery()
        )


def _entry_of(user_id: UserId, week: date) -> Select[CompetitionEntryModel]:
    return select(CompetitionEntryModel).where(
        CompetitionEntryModel.user_id == user_id.value,
        CompetitionEntryModel.week == week,
    )


def _entry_from_model(model: CompetitionEntryModel) -> CompetitionEntry:
    return CompetitionEntry(
        user_id=UserId(model.user_id),
        week=model.week,
        solves=tuple(
            CompetitionSolve(duration_ms=duration_ms, penalty=Penalty(penalty))
            for duration_ms, penalty in zip(
                model.durations_ms, model.penalties, strict=True
            )
        ),
        finished_at=model.finished_at,
    )


def _cube_to_json(cube: CubeState) -> dict[str, Any]:
    return {
        "corners": _pieces_to_json(cube.corners),
        "edges": _pieces_to_json(cube.edges),
    }


def _pieces_to_json(pieces: Pieces) -> dict[str, list[int]]:
    return {
        "pieces": list(pieces.pieces),
        "orientation": list(pieces.orientation),
    }


def _cube_from_json(cube: dict[str, Any]) -> CubeState:
    return CubeState(
        corners=_pieces_from_json(cube["corners"]),
        edges=_pieces_from_json(cube["edges"]),
    )


def _pieces_from_json(pieces: dict[str, list[int]]) -> Pieces:
    return Pieces(
        pieces=tuple(pieces["pieces"]), orientation=tuple(pieces["orientation"])
    )


class SqlAlchemyFriendRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def add(self, user_id: UserId, friend_id: UserId, at: datetime) -> None:
        await self._session.execute(
            insert(FriendModel)
            .values(user_id=user_id.value, friend_id=friend_id.value, created_at=at)
            .on_conflict_do_nothing()
        )

    async def remove(self, user_id: UserId, friend_id: UserId) -> None:
        await self._session.execute(
            delete(FriendModel).where(
                tuple_(FriendModel.user_id, FriendModel.friend_id).in_(
                    [
                        (user_id.value, friend_id.value),
                        (friend_id.value, user_id.value),
                    ]
                )
            )
        )

    async def has_added(self, user_id: UserId, friend_id: UserId) -> bool:
        found = await self._session.get(FriendModel, (user_id.value, friend_id.value))
        return found is not None

    async def list_added(self, user_id: UserId) -> list[UserId]:
        rows = await self._session.scalars(
            select(FriendModel.friend_id)
            .where(FriendModel.user_id == user_id.value)
            .order_by(FriendModel.created_at, FriendModel.friend_id)
        )
        return [UserId(row) for row in rows]

    async def list_added_by(self, user_id: UserId) -> list[UserId]:
        rows = await self._session.scalars(
            select(FriendModel.user_id)
            .where(FriendModel.friend_id == user_id.value)
            .order_by(FriendModel.created_at, FriendModel.user_id)
        )
        return [UserId(row) for row in rows]

    async def get_or_add_link(self, user_id: UserId, code: str) -> str:
        await self._session.execute(
            insert(FriendLinkModel)
            .values(user_id=user_id.value, code=code)
            .on_conflict_do_nothing(index_elements=[FriendLinkModel.user_id])
        )
        return (
            await self._session.scalars(
                select(FriendLinkModel.code).where(
                    FriendLinkModel.user_id == user_id.value
                )
            )
        ).one()

    async def replace_link(self, user_id: UserId, code: str) -> None:
        await self._session.execute(
            insert(FriendLinkModel)
            .values(user_id=user_id.value, code=code)
            .on_conflict_do_update(
                index_elements=[FriendLinkModel.user_id], set_={"code": code}
            )
        )

    async def find_by_link(self, code: str) -> UserId | None:
        found = await self._session.scalar(
            select(FriendLinkModel.user_id).where(FriendLinkModel.code == code)
        )
        return None if found is None else UserId(found)
