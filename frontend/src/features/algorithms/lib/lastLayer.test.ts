import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves } from '@/shared/lib/cubeState';

import { ALGORITHMS } from './algorithms';
import { drawnCubeOf, lastLayerOf, movesOnCube } from './lastLayer';

const named = (name: string) => ALGORITHMS.find((algorithm) => algorithm.name === name)!;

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

describe('movesOnCube', () => {
  it.each(ALGORITHMS)('solves the cube with the moves of $name', (algorithm) => {
    const { state, move } = movesOnCube(algorithm).at(-1)!;

    for (const face of Object.values(cubeStateFromMoves(move, state))) {
      expect(new Set(face).size).toBe(1);
    }
  });
});

describe('drawnCubeOf', () => {
  it('shows only yellow until the top is yellow', () => {
    expect(new Set(Object.values(drawnCubeOf(named('OLL 27'))).join(''))).toEqual(
      new Set(['Y', 'X']),
    );
    expect(drawnCubeOf(named('T')).F).toBe('GGOGGGGGG');
  });
});
