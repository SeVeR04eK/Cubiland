from collections.abc import AsyncIterator, Callable, Mapping, Sequence
from uuid import UUID

from sqlalchemy import Select
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.data_export.domain.repositories.user_data_repository import Record
from src.shared.domain import UserId

RECORDS_AT_ONCE = 1_000

# What to read for a section, given the id of the user.
type SectionQuery = Callable[[UUID], Select[*tuple[object, ...]]]


class SqlAlchemyUserDataRepository:
    """Reads the sections that the composition root defines.

    Only that one may know the tables of every module.
    """

    def __init__(
        self, session: AsyncSession, sections: Mapping[str, SectionQuery]
    ) -> None:
        self._session = session
        self._sections = sections

    async def read(
        self, user_id: UserId
    ) -> AsyncIterator[tuple[str, Sequence[Record]]]:
        async with self._session.begin():
            # Every query then sees the data as it was at the first one.
            await self._session.connection(
                execution_options={"isolation_level": "REPEATABLE READ"}
            )
            for section, query in self._sections.items():
                yield section, []
                result = await self._session.stream(
                    query(user_id.value),
                    execution_options={"yield_per": RECORDS_AT_ONCE},
                )
                async for rows in result.partitions():
                    yield section, [row._asdict() for row in rows]
