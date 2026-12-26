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
      // The top of a case of F2L has no colours.
      expect(new Set(face.replaceAll('X', '')).size).toBe(1);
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

  it('shows only the pair of F2L on top of the other pieces', () => {
    const { U, F, R, B, L, D } = drawnCubeOf(named('F2L 4'));
    expect(U).toBe('XGXXYXXXO');
    expect(F).toBe('XXGGGXGGX');
    expect(R).toBe('WXXXOOXOO');
    expect(B).toBe('XOXBBBBBB');
    expect(L).toBe('XXXRRRRRR');
    expect(D).toBe('WWXWWWWWW');
  });
});
