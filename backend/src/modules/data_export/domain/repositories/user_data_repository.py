from collections.abc import AsyncIterator, Mapping, Sequence
from typing import Protocol

from src.shared.domain import UserId

type Record = Mapping[str, object]


class UserDataRepository(Protocol):
    def read(self, user_id: UserId) -> AsyncIterator[tuple[str, Sequence[Record]]]:
        """Everything that is kept about the user, one section after another.

        A long section comes in several parts, so that it never has to fit into
        the memory at once. One without records comes once, empty. All parts
        describe the same moment.
        """
        ...
