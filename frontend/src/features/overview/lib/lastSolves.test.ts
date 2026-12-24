import { describe, expect, it } from 'vitest';

import { DNF } from '@/features/solving';
import { storedSolve } from '@/features/solving/test/fixtures';

import { lastSolvesOf } from './lastSolves';

/** Solves given newest first. */
const chartOf = (...results: (number | 'DNF')[]) =>
  lastSolvesOf(
    results.map((result, index) =>
      storedSolve(`solve-${index}`, 'session-1', {
        duration_ms: result === 'DNF' ? 1_000 : result,
        penalty: result === 'DNF' ? 'DNF' : 'NONE',
      }),
    ),
  );

describe('lastSolvesOf', () => {
  it('places every solve between the slowest and the fastest one', () => {
    const { solves } = chartOf(10_000, 'DNF', 20_000, 12_500);

    expect(solves.map(({ height }) => height)).toEqual([0.75, 0, null, 1]);
    expect(solves.map(({ isBest }) => isBest)).toEqual([false, false, false, true]);
  });

  it('marks the first of several equal best solves, all of them in the middle', () => {
    const { solves } = chartOf(10_000, 10_000);

    expect(solves).toEqual([
      { id: 'solve-1', result: 10_000, isBest: true, height: 0.5 },
      { id: 'solve-0', result: 10_000, isBest: false, height: 0.5 },
    ]);
  });

  it('has no best solve among DNFs', () => {
    expect(chartOf('DNF', 'DNF').solves.some(({ isBest }) => isBest)).toBe(false);
  });

  it('places the average of twelve solves on the same scale', () => {
    const times = Array.from({ length: 12 }, (_, index) => 10_000 + index * 1_000);

    expect(chartOf(...times)).toMatchObject({ average: 15_500, averageHeight: 0.5 });
    expect(chartOf(...times.slice(1))).toMatchObject({ average: null, averageHeight: null });
    expect(chartOf('DNF', 'DNF', ...times.slice(2))).toMatchObject({
      average: DNF,
      averageHeight: null,
    });
  });
});
