import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves } from './cubeState';
import { dailyScramble } from './dailyScramble';
import { FAMOUS_SOLVES } from './famousSolves';

describe('dailyScramble', () => {
  it('is the same all day and another one on the next day', () => {
    const morning = dailyScramble(new Date(2027, 2, 14, 0, 1));
    const evening = dailyScramble(new Date(2027, 2, 14, 23, 59));

    expect(evening).toEqual(morning);
    expect(dailyScramble(new Date(2027, 2, 15)).moves).not.toBe(morning.moves);
  });

  it('shows every famous solve before the first one comes again', () => {
    // Over the days on which the clocks change.
    const days = Array.from({ length: 400 }, (_, index) =>
      dailyScramble(new Date(2027, 0, 1 + index)),
    );

    expect(new Set(days.slice(0, FAMOUS_SOLVES.length).map(({ moves }) => moves)).size).toBe(
      FAMOUS_SOLVES.length,
    );
    days.slice(FAMOUS_SOLVES.length).forEach(({ solve }, index) => {
      expect(solve).toBe(days[index]!.solve);
    });
  });

  it('shows the cube that its moves lead to', () => {
    const { moves, state, solve } = dailyScramble(new Date(2027, 2, 14));

    expect(moves).toBe(solve.scramble);
    expect(state).toEqual(cubeStateFromMoves(moves));
  });
});
