from datetime import timedelta

from src.modules.identity.application.contracts import IdentityClock
from src.modules.identity.application.unit_of_work import IdentityUnitOfWork

# Long enough to look into a question about an email that did not arrive.
SENT_EMAIL_RETENTION = timedelta(days=7)
FAILED_EMAIL_RETENTION = timedelta(days=30)


class CleanupService:
    """Deletes what Identity no longer needs.

    Links and sessions go as soon as they expire. Until then a session that was
    already replaced has to stay: if its token comes back, somebody has stolen
    it, and all sessions of that sign-in end. Afterwards no browser can send it
    any more, because the cookie expires together with the token.
    """

    def __init__(self, unit_of_work: IdentityUnitOfWork, clock: IdentityClock) -> None:
        self._unit_of_work = unit_of_work
        self._clock = clock.now

    async def delete_expired(self) -> dict[str, int]:
        """Return how many rows were deleted of each kind."""
        now = self._clock()
        async with self._unit_of_work.transaction() as work:
            return {
                "sessions": await work.sessions.delete_expired(at=now),
                "verification_links": (
                    await work.email_verification_tokens.delete_expired(at=now)
                ),
                "password_reset_links": (
                    await work.password_reset_tokens.delete_expired(at=now)
                ),
                "email_changes": await work.email_changes.delete_expired(at=now),
                "emails": await work.email_outbox.delete_finished(
                    sent_before=now - SENT_EMAIL_RETENTION,
                    failed_before=now - FAILED_EMAIL_RETENTION,
                ),
            }
