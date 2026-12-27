from enum import StrEnum

# More than anyone has, and few enough to be loaded at once.
MAX_FRIENDS = 200


class Friendship(StrEnum):
    """How one user stands to another.

    Two users are friends once both have added each other. Until then, one of
    them asks the other.
    """

    NONE = "NONE"
    ASKED = "ASKED"
    ASKS_YOU = "ASKS_YOU"
    FRIENDS = "FRIENDS"


def friendship(*, has_added: bool, was_added: bool) -> Friendship:
    if has_added:
        return Friendship.FRIENDS if was_added else Friendship.ASKED
    return Friendship.ASKS_YOU if was_added else Friendship.NONE
