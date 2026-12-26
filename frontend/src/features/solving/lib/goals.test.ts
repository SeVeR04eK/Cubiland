import { describe, expect, it } from 'vitest';

import type { Goal, StatisticsTimes } from '../api/types';
import { distanceTo, goalTitle } from './goals';

const goal = (kind: Goal['kind'], target: number): Goal => ({
  kind,
  target,
  set_at: '2026-12-26T12:00:00Z',
});

/** Statistics with this best average of 12. */
const timesWith = (time_ms: number | null) =>
  ({
    metrics: [{ metric: 'AO12', current: null, best: { is_dnf: time_ms === null, time_ms } }],
  }) as unknown as StatisticsTimes;

describe('goalTitle', () => {
  it.each([
    [goal('SINGLE', 9_990), 'Single under 9.99'],
    [goal('AO12', 20_000), 'Average of 12 under 20.00'],
    [goal('AO100', 62_345), 'Average of 100 under 1:02.345'],
    [goal('SOLVES_A_DAY', 1), '1 solve a day'],
    [goal('SOLVES_A_DAY', 1_000), '1,000 solves a day'],
  ])('says it in words', (item, title) => expect(goalTitle(item)).toBe(title));
});

describe('distanceTo', () => {
  const average = goal('AO12', 20_000);

  it.each([
    ['slower', 21_340, 1_340],
    ['as fast', 20_000, 1],
    ['faster', 19_999, 0],
    ['only a DNF', null, null],
  ])('compares the best time, which is %s', (_what, best, distance) => {
    expect(distanceTo(average, { times: timesWith(best) })).toBe(distance);
  });

  it('counts the solves of today', () => {
    const daily = goal('SOLVES_A_DAY', 50);

    expect(distanceTo(daily, { solvesToday: 23 })).toBe(27);
    expect(distanceTo(daily, { solvesToday: 60 })).toBe(0);
  });

  it('does not know it before the numbers are loaded', () => {
    expect(distanceTo(average, {})).toBeUndefined();
    expect(distanceTo(goal('SOLVES_A_DAY', 50), {})).toBeUndefined();
  });

  it('has no distance without an average', () => {
    expect(distanceTo(goal('AO5', 20_000), { times: timesWith(21_340) })).toBeNull();
  });
});
