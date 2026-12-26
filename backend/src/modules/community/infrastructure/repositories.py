from collections.abc import Sequence
from typing import Any
from uuid import UUID

from sqlalchemy import Row, Select, Subquery, delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.community.domain import Board, Place, Report, Standing
from src.modules.community.infrastructure.models import ReportModel, StandingModel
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
                **content,
            )
            .on_conflict_do_update(
                constraint="uq_community_reports_reporter_reported", set_=content
            )
        )

    async def list_all(self) -> list[Report]:
        models = await self._session.scalars(
            select(ReportModel).order_by(ReportModel.created_at, ReportModel.id)
        )
        return [
            Report(
                id=model.id,
                reporter_id=UserId(model.reporter_id),
                reported_id=UserId(model.reported_id),
                text=model.text,
                created_at=model.created_at,
            )
            for model in models
        ]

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


class SqlAlchemyStandingRepository:
    """``visible_users`` selects the ids of those whose profile others see."""

    def __init__(self, session: AsyncSession, visible_users: Select[UUID]) -> None:
        self._session = session
        self._visible_users = visible_users

    async def list_competitors(self) -> list[UserId]:
        return [
            UserId(user_id)
            for user_id in await self._session.scalars(self._visible_users)
        ]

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
                StandingModel.user_id.not_in(self._visible_users)
            )
        )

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
