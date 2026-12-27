import pytest

from src.modules.community.domain import Friendship, friendship


@pytest.mark.parametrize(
    ("has_added", "was_added", "expected"),
    [
        (False, False, Friendship.NONE),
        (True, False, Friendship.ASKED),
        (False, True, Friendship.ASKS_YOU),
        (True, True, Friendship.FRIENDS),
    ],
)
def test_it_takes_both_to_be_friends(
    has_added: bool, was_added: bool, expected: Friendship
) -> None:
    assert friendship(has_added=has_added, was_added=was_added) is expected
