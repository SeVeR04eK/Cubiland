from collections.abc import Callable, Iterable
from dataclasses import dataclass

from src.modules.community.application.exceptions import (
    PersonNotFoundError,
    TooManyFriendsError,
)
from src.modules.community.application.people_service import find_person
from src.modules.community.application.standing_calculator import StandingCalculator
from src.modules.community.application.unit_of_work import CommunityUnitOfWork
from src.modules.community.domain import (
    MAX_FRIENDS,
    Board,
    Friendship,
    friendship,
)
from src.modules.user_profiles.domain import (
    InvalidUsernameError,
    Username,
    UserProfile,
)
from src.shared.clock import Clock
from src.shared.domain import UserId


@dataclass(frozen=True, slots=True, kw_only=True)
class Friend:
    person: UserProfile
    # The best results, without the boards that there is nothing for.
    bests: dict[Board, int]


@dataclass(frozen=True, slots=True, kw_only=True)
class FriendOverview:
    user: Friend
    friends: list[Friend]
    # Who waits for an answer of the user, and whose answer the user waits for.
    requests: list[UserProfile]
    asked: list[UserProfile]
    link_code: str


class FriendService:
    """Friends see each other's profile, also when it is private.

    A user can ask everyone with a visible profile. Private users stay unknown,
    so they send a link: who opens it and agrees is a friend at once.
    """

    def __init__(
        self,
        unit_of_work: CommunityUnitOfWork,
        standings: StandingCalculator,
        clock: Clock,
        new_code: Callable[[], str],
    ) -> None:
        self._unit_of_work = unit_of_work
        self._standings = standings
        self._clock = clock
        self._new_code = new_code

    async def get_overview(self, user_id: UserId) -> FriendOverview:
        async with self._unit_of_work.transaction() as work:
            user = await work.profiles.get_by_user_id(user_id)
            if user is None:
                raise PersonNotFoundError()
            added = await work.friends.list_added(user_id)
            added_by = await work.friends.list_added_by(user_id)
            people = {
                person.user_id: person
                for person in await work.profiles.list_by_user_ids({*added, *added_by})
                if person.hidden_at is None
            }

            def known(user_ids: Iterable[UserId]) -> list[UserProfile]:
                return [people[found] for found in user_ids if found in people]

            friends = known(found for found in added if found in added_by)
            # The solves since the last renewal count as well.
            await self._standings.renew(work, user_id)
            bests: dict[UserId, dict[Board, int]] = {}
            for standing in await work.standings.list_of(
                [user_id, *(friend.user_id for friend in friends)]
            ):
                bests.setdefault(standing.user_id, {})[standing.board] = standing.value
            return FriendOverview(
                user=Friend(person=user, bests=bests.get(user_id, {})),
                friends=[
                    Friend(person=friend, bests=bests.get(friend.user_id, {}))
                    for friend in friends
                ],
                requests=known(found for found in added_by if found not in added),
                # Asking opens no profile, also not one that became private since.
                asked=[
                    person
                    for person in known(
                        found for found in added if found not in added_by
                    )
                    if person.is_visible
                ],
                link_code=await work.friends.get_or_add_link(user_id, self._new_code()),
            )

    async def count_requests(self, user_id: UserId) -> int:
        async with self._unit_of_work.transaction() as work:
            added = await work.friends.list_added(user_id)
            asking = [
                found
                for found in await work.friends.list_added_by(user_id)
                if found not in added
            ]
            people = await work.profiles.list_by_user_ids(asking)
            return sum(person.hidden_at is None for person in people)

    async def get_friendship(self, user_id: UserId, username: str) -> Friendship:
        async with self._unit_of_work.transaction() as work:
            person = await find_person(work, username, user_id)
            return await _friendship(work, user_id, person.user_id)

    async def add(self, user_id: UserId, username: str) -> Friendship:
        """Ask the user with this name, or agree if they have asked.

        Raises ``PersonNotFoundError`` or ``TooManyFriendsError``.
        """
        async with self._unit_of_work.transaction() as work:
            person = await find_person(work, username, user_id)
            if person.user_id == user_id:
                raise PersonNotFoundError()
            await self._add(work, user_id, person.user_id)
            state = await _friendship(work, user_id, person.user_id)
            if state is Friendship.FRIENDS:
                await self._standings.renew(work, user_id)
                await self._standings.renew(work, person.user_id)
            return state

    async def remove(self, user_id: UserId, username: str) -> None:
        """End a friendship, refuse a request or take back one's own.

        A name that nobody has, or that the user does not see, is no error.
        """
        async with self._unit_of_work.transaction() as work:
            try:
                person = await work.profiles.get_by_username(Username(username))
            except InvalidUsernameError:
                return
            if person is not None:
                await work.friends.remove(user_id, person.user_id)

    async def renew_link(self, user_id: UserId) -> str:
        """Whoever has the link from before can no longer use it."""
        code = self._new_code()
        async with self._unit_of_work.transaction() as work:
            await work.friends.replace_link(user_id, code)
        return code

    async def get_by_link(self, code: str) -> UserProfile:
        """Who sent this link, or ``PersonNotFoundError``."""
        async with self._unit_of_work.transaction() as work:
            return await _person_of_link(work, code)

    async def accept_link(self, user_id: UserId, code: str) -> UserProfile:
        """Make the user and the sender friends, because both have agreed.

        Raises ``PersonNotFoundError`` or ``TooManyFriendsError``.
        """
        async with self._unit_of_work.transaction() as work:
            person = await _person_of_link(work, code)
            if person.user_id == user_id:
                raise PersonNotFoundError()
            for first, second in (
                (user_id, person.user_id),
                (person.user_id, user_id),
            ):
                await self._add(work, first, second)
                await self._standings.renew(work, first)
            return person

    async def _add(
        self, work: CommunityUnitOfWork, user_id: UserId, friend_id: UserId
    ) -> None:
        added = await work.friends.list_added(user_id)
        if friend_id in added:
            return
        if len(added) >= MAX_FRIENDS:
            raise TooManyFriendsError()
        await work.friends.add(user_id, friend_id, self._clock.now())


async def _friendship(
    work: CommunityUnitOfWork, user_id: UserId, other_id: UserId
) -> Friendship:
    return friendship(
        has_added=await work.friends.has_added(user_id, other_id),
        was_added=await work.friends.has_added(other_id, user_id),
    )


async def _person_of_link(work: CommunityUnitOfWork, code: str) -> UserProfile:
    owner = await work.friends.find_by_link(code)
    person = owner and await work.profiles.get_by_user_id(owner)
    if not person or person.hidden_at is not None:
        raise PersonNotFoundError()
    return person
