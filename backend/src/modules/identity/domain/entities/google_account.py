from dataclasses import dataclass
from datetime import datetime

from src.modules.identity.domain.value_objects.google_identity import GoogleIdentity
from src.shared.domain import UserId


@dataclass(frozen=True, slots=True)
class GoogleAccount:
    """A Google account that opens an account here. A user has one at most."""

    user_id: UserId
    # Its address is the one at the time of connecting, and only for display.
    identity: GoogleIdentity
    connected_at: datetime
