from dataclasses import dataclass
from uuid import UUID

from src.modules.community.application.exceptions import (
    PersonNotFoundError,
    ReportNotFoundError,
)
from src.modules.community.application.unit_of_work import CommunityUnitOfWork
from src.modules.community.domain import Report
from src.modules.user_profiles.domain import (
    InvalidUsernameError,
    Username,
    UserProfile,
)
from src.shared.clock import Clock
from src.shared.domain import UserId


@dataclass(frozen=True, slots=True, kw_only=True)
class ReportedPerson:
    report: Report
    person: UserProfile
    reporter: UserProfile


class ModerationService:
    """What administrators do about profiles and messages that break the rules.

    Callers have checked that an administrator asks.
    """

    def __init__(self, unit_of_work: CommunityUnitOfWork, clock: Clock) -> None:
        self._unit_of_work = unit_of_work
        self._clock = clock

    async def list_reports(self) -> list[ReportedPerson]:
        async with self._unit_of_work.transaction() as work:
            reports = await work.reports.list_all()
            user_ids = {
                user_id
                for report in reports
                for user_id in (report.reporter_id, report.reported_id)
            }
            profiles = {
                profile.user_id: profile
                for profile in await work.profiles.list_by_user_ids(user_ids)
            }
        return [
            ReportedPerson(
                report=report,
                person=profiles[report.reported_id],
                reporter=profiles[report.reporter_id],
            )
            for report in reports
        ]

    async def dismiss_report(self, report_id: UUID) -> None:
        async with self._unit_of_work.transaction() as work:
            if not await work.reports.delete(report_id):
                raise ReportNotFoundError()

    async def delete_message(self, message_id: UUID) -> None:
        """Delete it if it is still there, and settle the reports about it."""
        async with self._unit_of_work.transaction() as work:
            await work.messages.delete(message_id)
            await work.reports.delete_about_message(message_id)

    async def list_hidden(self) -> list[UserProfile]:
        async with self._unit_of_work.transaction() as work:
            return await work.profiles.list_hidden()

    async def hide(self, username: str) -> UserId:
        """Hide the profile, which also settles every report about it."""
        async with self._unit_of_work.transaction() as work:
            person = await _person(work, username)
            person.hide(self._clock.now())
            await work.profiles.update(person)
            await work.reports.delete_about(person.user_id)
        return person.user_id

    async def unhide(self, username: str) -> UserId:
        """Leave it to the user again whether others see the profile."""
        async with self._unit_of_work.transaction() as work:
            person = await _person(work, username)
            person.unhide()
            await work.profiles.update(person)
        return person.user_id


async def _person(work: CommunityUnitOfWork, username: str) -> UserProfile:
    """The profile, locked against changes that the user makes meanwhile."""
    try:
        profile = await work.profiles.get_by_username(Username(username))
    except InvalidUsernameError:
        raise PersonNotFoundError() from None
    locked = profile and await work.profiles.get_by_user_id_for_update(profile.user_id)
    if locked is None:
        raise PersonNotFoundError()
    return locked
