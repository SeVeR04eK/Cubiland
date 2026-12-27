from typing import Protocol
from uuid import UUID

from src.modules.community.domain.entities import Report
from src.shared.domain import UserId


class ReportRepository(Protocol):
    async def put(self, report: Report) -> None:
        """Store the report in place of an earlier one by the same user.

        That is one about the same profile, or about the same message.
        """
        ...

    async def list_all(self) -> list[Report]:
        """Every report, the oldest first."""
        ...

    async def delete(self, report_id: UUID) -> bool:
        """Delete a report, and return whether there was one."""
        ...

    async def delete_about(self, user_id: UserId) -> None: ...

    async def delete_about_message(self, message_id: UUID) -> None: ...
