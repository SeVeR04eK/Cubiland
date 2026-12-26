import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';

import { ALGORITHMS, withMoves } from './algorithms';
import { learningTextOf } from './describe';
import { drawnCubeOf } from './lastLayer';
import { OTHER_WAYS } from './otherWays';

const withOthers = ALGORITHMS.filter(({ ways }) => ways.length > 1);

describe('OTHER_WAYS', () => {
  it('belongs to cases that there are', () => {
    expect(withOthers.map(({ name }) => name).toSorted()).toEqual(
      Object.keys(OTHER_WAYS).toSorted(),
    );
  });

  it.each(withOthers)('has only algorithms that solve $name as it is held', (algorithm) => {
    const { ways } = algorithm;

    expect(new Set(ways.map(({ moves }) => moves)).size).toBe(ways.length);
    for (const { moves } of ways) {
      expect(drawnCubeOf(withMoves(algorithm, moves))).toEqual(drawnCubeOf(algorithm));
    }
  });

  it.each(withOthers)('leaves the cube held as it was after $name', ({ ways }) => {
    for (const { moves } of ways) {
      const cube = cubeStateFromMoves(moves);
      for (const [face, stickers] of Object.entries(SOLVED_CUBE)) {
        expect(cube[face as keyof typeof cube][4]).toBe(stickers[4]);
      }
    }
  });

  it('can say how to learn each of them', () => {
    for (const way of ALGORITHMS.flatMap(({ ways }) => ways)) {
      expect(learningTextOf(way)).not.toMatch(/undefined/);
    }
  });
});

describe('withMoves', () => {
  const [algorithm] = withOthers as [(typeof withOthers)[number]];

  it('keeps the case and all of its algorithms', () => {
    const other = algorithm.ways[1]!;

    expect(withMoves(algorithm, other.moves)).toEqual({ ...algorithm, ...other });
  });

  it.each([undefined, 'R U Q', "R U R' U'"])(
    'ignores %s, which the case does not have',
    (moves) => {
      expect(withMoves(algorithm, moves)).toBe(algorithm);
    },
  );
});
