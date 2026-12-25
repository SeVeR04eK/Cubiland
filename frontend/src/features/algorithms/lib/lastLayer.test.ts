import { describe, expect, it } from 'vitest';

import { ALGORITHMS } from './algorithms';
import { lastLayerOf } from './lastLayer';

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
