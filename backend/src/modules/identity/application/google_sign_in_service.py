import base64
import hashlib
import secrets
from dataclasses import dataclass
from enum import Enum, auto
from uuid import uuid4

import structlog

from src.modules.identity.application.contracts import GoogleProvider, IdentityClock
from src.modules.identity.application.exceptions import (
    GoogleSignInError,
    UsernameUnavailableError,
)
from src.modules.identity.application.session_issuer import (
    AuthenticationResult,
    SessionIssuer,
)
from src.modules.identity.application.unit_of_work import IdentityUnitOfWork
from src.modules.identity.domain.entities.google_account import GoogleAccount
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    EmailAlreadyExistsError,
    GoogleAccountTakenError,
    InactiveUserError,
)
from src.modules.identity.domain.value_objects.device import Device
from src.modules.identity.domain.value_objects.google_identity import GoogleIdentity
from src.modules.identity.domain.value_objects.role import Role
from src.shared.domain import UserId

security_logger = structlog.get_logger("security")


@dataclass(frozen=True, slots=True)
class GoogleFlow:
    """What the browser keeps while the user is at Google.

    Only this browser can finish what it has begun, so nobody can bring someone
    else into an account that is not theirs.
    """

    state: str
    nonce: str
    code_verifier: str


class Unknown(Enum):
    """Why a Google account does not open an account here yet."""

    # The user has none, and chooses a username next.
    NEW = auto()
    # There is one with this address. Its password shows that it is theirs.
    EMAIL_TAKEN = auto()


class GoogleSignInService:
    """Lets users in with a Google account in place of a password."""

    def __init__(
        self,
        unit_of_work: IdentityUnitOfWork,
        provider: GoogleProvider,
        issuer: SessionIssuer,
        clock: IdentityClock,
    ) -> None:
        self._unit_of_work = unit_of_work
        self._provider = provider
        self._issuer = issuer
        self._clock = clock.now

    def begin(self) -> tuple[str, GoogleFlow]:
        """The address of Google's page, and what to remember until they are back."""
        flow = GoogleFlow(*(secrets.token_urlsafe(32) for _ in range(3)))
        digest = hashlib.sha256(flow.code_verifier.encode("ascii")).digest()
        url = self._provider.authorization_url(
            state=flow.state,
            nonce=flow.nonce,
            code_challenge=base64.urlsafe_b64encode(digest).rstrip(b"=").decode(),
        )
        return url, flow

    async def identify(self, flow: GoogleFlow, state: str, code: str) -> GoogleIdentity:
        if not secrets.compare_digest(flow.state.encode(), state.encode()):
            raise GoogleSignInError("The answer belongs to another sign-in.")
        return await self._provider.identify(
            code, nonce=flow.nonce, code_verifier=flow.code_verifier
        )

    async def sign_in(
        self, identity: GoogleIdentity, device: Device | None = None
    ) -> AuthenticationResult | Unknown:
        async with self._unit_of_work.transaction() as work:
            user = await self._find_user(work, identity)
            if isinstance(user, Unknown):
                return user
            if not user.is_active or not await work.users.get_roles(user.id):
                raise InactiveUserError()
            return await self._open_session(work, user.id, device)

    async def register(
        self, identity: GoogleIdentity, username: str, device: Device | None = None
    ) -> AuthenticationResult:
        """Create an account without a password. Google has confirmed the address."""
        username = self._unit_of_work.profiles.normalize_username(username)
        async with self._unit_of_work.transaction() as work:
            # The unique constraints are the real guard, as in RegistrationService.
            if await work.google_accounts.get_by_subject(identity.subject) is not None:
                raise GoogleAccountTakenError()
            if await work.users.get_by_email(identity.email) is not None:
                raise EmailAlreadyExistsError()
            if await work.profiles.is_username_taken(username):
                raise UsernameUnavailableError()

            user = User.create(identity.email, None)
            user.verify_email()
            await work.users.add(user)
            # The rows below refer to the one of the user.
            await work.flush()
            await work.profiles.create_profile(user.id, username, None)
            await work.users.assign_role(user.id, Role.USER)
            await work.google_accounts.add(
                GoogleAccount(user.id, identity, self._clock())
            )
            result = await self._open_session(work, user.id, device)
        security_logger.info("security_event_google_registration")
        return result

    async def _find_user(
        self, work: IdentityUnitOfWork, identity: GoogleIdentity
    ) -> User | Unknown:
        connected = await work.google_accounts.get_by_subject(identity.subject)
        if connected is not None:
            user = await work.users.get_by_id_for_update(connected.user_id)
            return user if user is not None else Unknown.NEW

        user = await work.users.get_by_email_for_update(identity.email)
        if user is None:
            return Unknown.NEW
        if user.is_verified or not user.is_active:
            return Unknown.EMAIL_TAKEN
        # Nobody has ever been in this account, because the address was never
        # confirmed. Its owner takes it over now. The password goes, because someone
        # else can have chosen it to get in later.
        now = self._clock()
        user.remove_password(at=now)
        user.verify_email(at=now)
        await work.users.update(user)
        await work.google_accounts.add(GoogleAccount(user.id, identity, now))
        return user

    async def _open_session(
        self, work: IdentityUnitOfWork, user_id: UserId, device: Device | None
    ) -> AuthenticationResult:
        session, result = self._issuer.issue(user_id, uuid4(), self._clock(), device)
        await work.sessions.add(session)
        return result
