import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves, invertMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';

import { ALGORITHMS, lastLayerOf } from './lastLayer';

const isOll = ({ name }: { name: string }) => name.startsWith('OLL ');
const named = (name: string) => ALGORITHMS.find((algorithm) => algorithm.name === name)!;

describe('ALGORITHMS', () => {
  it('has every case of the last layer once', () => {
    const numbers = ALGORITHMS.filter(isOll).map(({ name }) => Number(name.slice(4)));

    expect(numbers.toSorted((a, b) => a - b)).toEqual(Array.from({ length: 57 }, (_, i) => i + 1));
    expect(ALGORITHMS).toHaveLength(78);
    expect(new Set(ALGORITHMS.map(({ name }) => name)).size).toBe(78);
    expect(new Set(ALGORITHMS.map((each) => JSON.stringify(lastLayerOf(each)))).size).toBe(78);
  });

  it.each(ALGORITHMS)('$name changes only the last layer', ({ moves }) => {
    const { D, ...sides } = cubeStateFromMoves(invertMoves(moves));

    expect(D).toBe(SOLVED_CUBE.D);
    for (const face of ['F', 'R', 'B', 'L'] as const) {
      expect(sides[face].slice(3)).toBe(SOLVED_CUBE[face].slice(3));
    }
  });

  it('has a yellow top only in the cases that move pieces', () => {
    for (const algorithm of ALGORITHMS) {
      const { top, arrows } = lastLayerOf(algorithm);
      expect(top === 'YYYYYYYYY').toBe(!isOll(algorithm));
      expect(arrows.length > 0).toBe(!isOll(algorithm));
    }
  });
});

describe('lastLayerOf', () => {
  it('shows what is beside the top as it is seen from above', () => {
    expect(lastLayerOf(named('Ua'))).toMatchObject({
      back: 'BBB',
      left: 'RGR',
      right: 'ORO',
      front: 'GOG',
    });
  });

  it('leads each piece to where the moves bring it', () => {
    expect(lastLayerOf(named('Ua')).arrows).toEqual(
      expect.arrayContaining([
        { from: 5, to: 3, isSwap: false },
        { from: 3, to: 7, isSwap: false },
        { from: 7, to: 5, isSwap: false },
      ]),
    );
  });

  it('has one arrow for two pieces that change places', () => {
    const { arrows } = lastLayerOf(named('H'));

    expect(arrows).toHaveLength(2);
    expect(arrows).toEqual(
      expect.arrayContaining([
        { from: 1, to: 7, isSwap: true },
        { from: 3, to: 5, isSwap: true },
      ]),
    );
  });
});
