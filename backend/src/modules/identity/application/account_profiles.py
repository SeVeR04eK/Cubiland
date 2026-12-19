from dataclasses import dataclass
from typing import Protocol

from src.modules.identity.domain.value_objects.user_id import UserId


@dataclass(frozen=True, slots=True)
class AccountProfile:
    """The public profile created together with an account at registration."""

    username: str
    display_name: str


class AccountProfiles(Protocol):
    """What Identity needs from the module that owns usernames and profiles.

    Identity owns this contract; the profiles module implements it and the
    composition root wires the implementation into the identity unit of work.
    Usernames cross the boundary as plain normalized strings, so Identity never
    depends on the profiles module's value objects or exceptions: failures are
    reported as ``InvalidAccountProfileError`` / ``UsernameUnavailableError``.

    Every async method must run on the identity unit of work's database
    session, inside its open transaction. That is what keeps account and
    profile creation atomic: a failure anywhere in registration rolls back the
    profile together with the account.
    """

    def normalize_username(self, username: str) -> str:
        """Validate and normalize a username without touching storage.

        Raises ``InvalidAccountProfileError`` if the username is not allowed.
        """
        ...

    async def is_username_taken(self, username: str) -> bool: ...

    async def find_user_id_by_username(self, username: str) -> UserId | None: ...

    async def create_profile(
        self,
        user_id: UserId,
        username: str,
        display_name: str | None,
    ) -> AccountProfile:
        """Create the profile for a new account in the current transaction.

        Raises ``UsernameUnavailableError`` when the username is taken (also
        when a concurrent registration wins the unique constraint) and
        ``InvalidAccountProfileError`` for an invalid username or display name.
        """
        ...
