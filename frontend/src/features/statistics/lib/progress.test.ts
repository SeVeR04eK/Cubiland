import { describe, expect, it } from 'vitest';

import { METRICS } from '@/features/solving';

import type { TrendPoint } from '../api/trends';
import { averagesOf } from './averages';
import { nextAverageTitle, progressOf, progressTitle } from './progress';

const NOW = new Date('2026-12-22T19:30:00');
const SINCE = '2026-12-07T18:00:00';

const point = (day: number, ao12: number | 'DNF' | null): TrendPoint => {
  const at = `2026-12-${String(day).padStart(2, '0')}T18:00:00`;
  return {
    first_solved_at: at,
    last_solved_at: at,
    solve_count: 1,
    dnf_count: 0,
    mean_ms: 60_000,
    best_ms: 60_000,
    ...averagesOf(() => null),
    ao12: ao12 === null ? null : { is_dnf: ao12 === 'DNF', time_ms: ao12 === 'DNF' ? null : ao12 },
  };
};

describe('progressOf', () => {
  it('compares the first average of 12 that has a time with the last', () => {
    const points = [point(1, null), point(6, 'DNF'), point(7, 84_390), point(9, 80_000)];
    expect(progressOf([...points, point(20, 67_250), point(21, 'DNF')])).toEqual({
      from: 84_390,
      to: 67_250,
      since: SINCE,
      isFirst: false,
    });
  });

  it('knows a single one, and none', () => {
    expect(progressOf([point(1, null), point(2, 70_000)])).toMatchObject({ isFirst: true });
    expect(progressOf([point(1, null), point(2, 'DNF')])).toBeNull();
  });
});

describe('progressTitle', () => {
  it.each([
    [84_390, 67_250, SINCE, '17 seconds faster since 7 December'],
    [20_000, 22_430, SINCE, '2.4 seconds slower since 7 December'],
    [21_000, 20_000, SINCE, '1 second faster since 7 December'],
    [400_000, 230_000, SINCE, '3 minutes faster since 7 December'],
    [20_010, 20_000, SINCE, 'As fast as on 7 December'],
    [22_000, 20_000, '2026-12-22T09:00:00', '2 seconds faster today'],
    [20_010, 20_000, '2026-12-22T09:00:00', 'As fast as earlier today'],
    [22_000, 20_000, '2025-12-07T18:00:00', '2 seconds faster since 7 December 2025'],
  ])('from %i to %i since %s is "%s"', (from, to, since, title) => {
    const shown = progressTitle({ from, to, since, isFirst: false }, NOW);
    expect(shown.replaceAll('\u00a0', ' ')).toBe(title);
  });

  it('greets the first one', () => {
    const first = { from: 20_000, to: 20_000, since: SINCE, isFirst: true };
    expect(progressTitle(first, NOW)).toBe('Your first average of 12');
  });
});

describe('nextAverageTitle', () => {
  const at = { session_id: 'main', first_solved_at: SINCE, last_solved_at: SINCE };
  const best = { is_dnf: false, time_ms: 20_000, ...at };

  it.each([
    [1, 'Two more solves for your first mean of 3'],
    [4, 'One more solve for your first average of 5'],
    [11, 'One more solve for your first average of 12'],
  ])('with %i solves is "%s"', (count, title) => {
    const metrics = METRICS.map(({ metric, solves }) => ({
      metric,
      current: null,
      best: solves <= count ? best : null,
    }));
    expect(nextAverageTitle(metrics, count)).toBe(title);
  });
});
