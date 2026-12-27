import { describe, expect, it } from 'vitest';

import type { Friend } from '../api/friendApi';
import { rankFriends } from './rankFriends';

const friend = (name: string, bests: Friend['bests']): Friend => ({
  person: { username: name.toLowerCase(), display_name: name, avatar_media_id: null },
  bests,
});
const PEOPLE = [
  friend('Aiko', {}),
  friend('Marta', { SINGLE: 9_000, STARS: 10 }),
  friend('Jonas', { SINGLE: 8_000, STARS: 40 }),
  friend('Ben', { SINGLE: 8_000 }),
];
const listed = (board: Parameters<typeof rankFriends>[0]) =>
  rankFriends(board, PEOPLE).map(({ place, person }) => [place, person.display_name]);

describe('rankFriends', () => {
  it('puts the least time first, and shares a place between equal ones', () => {
    expect(listed('SINGLE')).toEqual([
      [1, 'Ben'],
      [1, 'Jonas'],
      [3, 'Marta'],
      [null, 'Aiko'],
    ]);
  });

  it('puts the most stars first', () => {
    expect(listed('STARS')).toEqual([
      [1, 'Jonas'],
      [2, 'Marta'],
      [null, 'Aiko'],
      [null, 'Ben'],
    ]);
  });
});
