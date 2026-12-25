import { describe, expect, it } from 'vitest';

import {
  formatStep,
  formatTick,
  labelledPoints,
  solvesPerSticker,
  timeTicks,
  usualTimes,
} from './chart';

describe('timeTicks', () => {
  it('puts round times around the values', () => {
    expect(timeTicks([47_300, 45_100, 42_800])).toEqual([
      43_000, 44_000, 45_000, 46_000, 47_000, 48_000,
    ]);
  });

  it('leaves the fastest time a little below the lowest line', () => {
    expect(timeTicks([58_410, 95_000])).toEqual([60_000, 70_000, 80_000, 90_000, 100_000]);
  });

  it('has fewer lines where they are asked for, and still reaches the slowest time', () => {
    const hour = 3_600_000;
    expect(timeTicks([3_340, 5_210], 3)).toEqual([3_000, 4_000, 5_000, 6_000]);
    expect(timeTicks([hour, 20 * hour, 21 * hour], 3)).toEqual([0, 7 * hour, 14 * hour, 21 * hour]);
  });

  it.each([[[42_810]], [[0]], [[9_000, 9_001]], [[8_000, 3_600_000]], [[1_000, 86_400_000]]])(
    'gives %j a scale with a few lines',
    (values) => {
      const ticks = timeTicks(values);
      const height = ticks.at(-1)! - ticks[0]!;

      expect(ticks[0]).toBeGreaterThanOrEqual(0);
      expect(ticks[0]! - Math.min(...values)).toBeLessThanOrEqual(0.13 * height);
      expect(ticks.at(-1)).toBeGreaterThanOrEqual(Math.max(...values));
      expect(ticks.length).toBeGreaterThanOrEqual(2);
      expect(ticks.length).toBeLessThanOrEqual(6);
    },
  );
});

describe('usualTimes', () => {
  it('leaves out a timer that nobody stopped', () => {
    const times = Array.from({ length: 14 }, (_, index) => 60_000 + index * 1_000);
    expect(usualTimes([...times, 5_025_000])).toEqual(times);
  });

  it('keeps times that only differ a lot', () => {
    expect(usualTimes([20_000, 45_000, 95_000])).toEqual([20_000, 45_000, 95_000]);
    expect(usualTimes([5_000])).toEqual([5_000]);
  });
});

describe('formatTick', () => {
  it.each([
    [50_000, 2_000, '50'],
    [9_500, 500, '9.5'],
    [9_050, 50, '9.05'],
    [90_000, 30_000, '1:30'],
    [3_600_000, 1_800_000, '1:00:00'],
  ])('shows %i ms with a step of %i ms as "%s"', (ms, step, text) => {
    expect(formatTick(ms, step)).toBe(text);
  });
});

describe('labelledPoints', () => {
  it('labels the first point, and then the start of other days that are far enough', () => {
    const days = ['1', '1', '2', '3', '3', '3', '4', '4', '5'];
    expect(labelledPoints(days, 3)).toEqual([0, 3, 6]);
  });

  it('labels a single day once', () => {
    expect(labelledPoints(['1', '1', '1'], 6)).toEqual([0]);
  });
});

describe('solvesPerSticker', () => {
  it.each([
    [1, 1],
    [15, 1],
    [16, 2],
    [31, 5],
    [76, 10],
    [4_000, 500],
  ])('for a pile of %i solves is %i', (highest, size) => {
    expect(solvesPerSticker(highest, 15)).toBe(size);
  });
});

describe('formatStep', () => {
  it.each([
    [200, '0.2 seconds'],
    [500, 'half a second'],
    [1_000, 'one second'],
    [5_000, 'five seconds'],
    [60_000, 'one minute'],
    [1_200_000, '20 minutes'],
    [7_200_000, 'two hours'],
  ])('says %i ms as "%s"', (ms, text) => {
    expect(formatStep(ms)).toBe(text);
  });
});
