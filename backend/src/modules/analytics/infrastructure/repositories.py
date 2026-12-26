from collections.abc import Sequence
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.analytics.domain import CountKind, DailyCount
from src.modules.analytics.infrastructure.models import DailyCountModel


class SqlAlchemyDailyCountRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def raise_to(self, counts: Sequence[DailyCount]) -> None:
        if not counts:
            return
        statement = insert(DailyCountModel).values(
            [
                {
                    "day": count.day,
                    "kind": count.kind.value,
                    "name": count.name,
                    "count": count.count,
                }
                for count in counts
            ]
        )
        await self._session.execute(
            statement.on_conflict_do_update(
                index_elements=[
                    DailyCountModel.day,
                    DailyCountModel.kind,
                    DailyCountModel.name,
                ],
                # Redis starts from zero when it loses its data.
                set_={
                    "count": func.greatest(
                        DailyCountModel.count, statement.excluded.count
                    )
                },
            )
        )

    async def list_between(self, first: date, last: date) -> list[DailyCount]:
        models = await self._session.scalars(
            select(DailyCountModel)
            .where(DailyCountModel.day.between(first, last))
            # Equal sums then come in a fixed order.
            .order_by(DailyCountModel.day, DailyCountModel.kind, DailyCountModel.name)
        )
        return [
            DailyCount(
                day=model.day,
                kind=CountKind(model.kind),
                name=model.name,
                count=model.count,
            )
            for model in models
        ]
