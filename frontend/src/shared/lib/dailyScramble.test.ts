import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves, splitMoves } from './cubeState';
import { dailyScramble } from './dailyScramble';

const days = Array.from({ length: 400 }, (_, index) => new Date(2027, 0, 1 + index));

describe('dailyScramble', () => {
  it('is the same all day and another one on the next day', () => {
    const morning = dailyScramble(new Date(2027, 2, 14, 0, 1));
    const evening = dailyScramble(new Date(2027, 2, 14, 23, 59));

    expect(evening).toEqual(morning);
    expect(dailyScramble(new Date(2027, 2, 15)).moves).not.toBe(morning.moves);
    expect(new Set(days.map((day) => dailyScramble(day).moves)).size).toBe(days.length);
  });

  it('shows the cube that its moves lead to', () => {
    const { moves, state } = dailyScramble(new Date(2027, 2, 14));

    expect(state).toEqual(cubeStateFromMoves(moves));
  });

  it('has 21 moves, none of which undoes or repeats the one before', () => {
    const axis = (face: string) => ['UD', 'LR', 'FB'].findIndex((pair) => pair.includes(face));

    for (const day of days) {
      const faces = splitMoves(dailyScramble(day).moves).map((move) => move.charAt(0));
      expect(faces).toHaveLength(21);
      faces.forEach((face, index) => {
        const [before, earlier] = [faces[index - 1], faces[index - 2]];
        expect(face).not.toBe(before);
        if (before && earlier && axis(before) === axis(face)) {
          expect(axis(earlier)).not.toBe(axis(face));
        }
      });
    }
  });
});
