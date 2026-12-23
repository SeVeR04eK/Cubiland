import { describe, expect, it } from 'vitest';

import { formatTick, spread, timeTicks } from './chart';

describe('timeTicks', () => {
  it('puts round times around all values', () => {
    expect(timeTicks([47_300, 45_100, 42_800])).toEqual([40_000, 42_000, 44_000, 46_000, 48_000]);
  });

  it.each([[[42_810]], [[0]], [[9_000, 9_001]], [[8_000, 3_600_000]], [[1_000, 86_400_000]]])(
    'gives %j a scale with a few lines',
    (values) => {
      const ticks = timeTicks(values);

      expect(ticks[0]).toBeGreaterThanOrEqual(0);
      expect(ticks[0]).toBeLessThanOrEqual(Math.min(...values));
      expect(ticks.at(-1)).toBeGreaterThan(Math.max(...values));
      expect(ticks.length).toBeGreaterThanOrEqual(2);
      expect(ticks.length).toBeLessThanOrEqual(7);
    },
  );
});

describe('formatTick', () => {
  it.each([
    [50_000, 2_000, '50 s'],
    [9_500, 500, '9.5 s'],
    [9_050, 50, '9.05 s'],
    [90_000, 30_000, '1:30'],
    [3_600_000, 1_800_000, '1:00:00'],
  ])('shows %i ms with a step of %i ms as "%s"', (ms, step, text) => {
    expect(formatTick(ms, step)).toBe(text);
  });
});

describe('spread', () => {
  it('goes from the first to the last', () => {
    expect(spread(100, 4)).toEqual([0, 33, 66, 99]);
    expect(spread(3, 7)).toEqual([0, 1, 2]);
    expect(spread(1, 7)).toEqual([0]);
  });
});
