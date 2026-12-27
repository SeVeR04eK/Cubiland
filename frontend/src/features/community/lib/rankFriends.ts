import type { Friend } from '../api/friendApi';
import type { Board, Person } from '../api/leaderboardApi';

export interface ListedPerson {
  person: Person;
  /** Both are null for someone without a result. */
  place: number | null;
  value: number | null;
}

/** The best first. Those with the same value share a place, and those without one come last. */
export function rankFriends(board: Board, friends: Friend[]): ListedPerson[] {
  // The most stars win, but the least time.
  const sign = board === 'STARS' ? -1 : 1;
  const rank = ({ bests }: Friend) => {
    const value = bests[board];
    return value === undefined ? Infinity : sign * value;
  };
  return friends
    .toSorted((a, b) => {
      const [first, second] = [rank(a), rank(b)];
      return first === second
        ? a.person.display_name.localeCompare(b.person.display_name)
        : first - second;
    })
    .map((friend) => {
      const value = friend.bests[board] ?? null;
      const better = friends.filter((other) => rank(other) < rank(friend)).length;
      return { person: friend.person, value, place: value === null ? null : better + 1 };
    });
}
