from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.community.domain import Report
from src.modules.community.infrastructure.models import ReportModel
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
