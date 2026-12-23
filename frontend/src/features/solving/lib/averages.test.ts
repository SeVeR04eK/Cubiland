import { describe, expect, it } from 'vitest';

import {
  type Average,
  calculateMean,
  calculateMetric,
  DNF,
  formatAverage,
  type Metric,
  METRICS,
} from './averages';

const rule = (metric: Metric) => METRICS.find((item) => item.metric === metric)!;
const calculate = (metric: Metric, oldestFirst: number[]) =>
  calculateMetric(oldestFirst.toReversed(), rule(metric));

/** The rules written out once more, to compare with. */
function byDefinition(results: number[], { solves, trim }: { solves: number; trim: number }) {
  const values = [];
  for (let start = 0; start + solves <= results.length; start += 1) {
    const counted = results
      .slice(start, start + solves)
      .sort((a, b) => a - b)
      .slice(trim, solves - trim);
    values.push(Math.round(counted.reduce((sum, time) => sum + time, 0) / counted.length));
  }
  return values.length > 0
    ? { current: values[0], best: Math.min(...values) }
    : { current: null, best: null };
}

// The same cases as in backend/tests/unit/statistics/test_averages.py.
describe('calculateMetric', () => {
  it('takes the plain mean of three solves for Mo3, and one DNF makes it a DNF', () => {
    expect(calculate('MO3', [10_000, 11_000, 15_000]).current).toBe(12_000);
    expect(calculate('MO3', [10_000, DNF, 15_000]).current).toBe(DNF);
  });

  it('leaves the best and the worst solve out of an Ao5, a DNF being the worst', () => {
    expect(calculate('AO5', [1_000, 12_000, 10_000, 14_000, 99_000]).current).toBe(12_000);
    expect(calculate('AO5', [10_000, DNF, 12_000, 14_000, 9_000]).current).toBe(12_000);
  });

  it.each([
    ['SINGLE', 1, 0],
    ['MO3', 3, 0],
    ['AO5', 5, 1],
    ['AO12', 12, 1],
    ['AO25', 25, 2],
    ['AO50', 50, 3],
    ['AO100', 100, 5],
  ] as const)('%s needs %i solves and allows %i DNFs', (metric, solves, allowed) => {
    const results = (dnfs: number) => [
      ...Array<number>(solves - dnfs).fill(10_000),
      ...Array<number>(dnfs).fill(DNF),
    ];

    expect(calculate(metric, Array<number>(solves - 1).fill(DNF)).current).toBeNull();
    expect(calculate(metric, results(allowed)).current).toBe(10_000);
    expect(calculate(metric, results(allowed + 1)).current).toBe(DNF);
  });

  it('takes the newest solves for current, and the fastest in a row for best', () => {
    expect(calculate('MO3', [30_000, 9_000, 9_000, 9_000, 30_000])).toEqual({
      current: 16_000,
      best: 9_000,
    });
  });

  it('rounds to whole milliseconds, half up', () => {
    expect(calculate('MO3', [1_000, 1_000, 1_001]).current).toBe(1_000);
    expect(calculate('MO3', [1_000, 1_001, 1_001]).current).toBe(1_001);
    expect(calculateMean([1_000, 1_001]).mean).toBe(1_001);
  });

  it('gives the results of the definition for a long session', () => {
    // Made up, but the same in every run.
    let seed = 7;
    const results = Array.from({ length: 260 }, () => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed % 25 === 0 ? DNF : 8_000 + (seed % 9_000);
    });

    for (const metric of METRICS) {
      expect(calculateMetric(results, metric)).toEqual(byDefinition(results, metric));
    }
  });
});

describe('calculateMean', () => {
  it('leaves out DNFs and has no value without a time', () => {
    expect(calculateMean([1_484, 2_114, DNF])).toEqual({ mean: 1_799, timed: 2 });
    expect(calculateMean([DNF])).toEqual({ mean: null, timed: 0 });
  });
});

describe('formatAverage', () => {
  it.each<[Average, string]>([
    [1_799, '1.79'],
    [DNF, 'DNF'],
    [null, '—'],
    [undefined, ''],
  ])('shows %s as "%s"', (value, text) => {
    expect(formatAverage(value)).toBe(text);
  });
});
