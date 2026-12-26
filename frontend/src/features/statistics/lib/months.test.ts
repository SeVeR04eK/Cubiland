import { describe, expect, it } from 'vitest';

import type { MonthStatistics } from '../api/months';
import { compareMonths, monthsSummary } from './months';

const NOW = new Date(2026, 11, 26);
const month = (name: string, mean_ms: number | null): MonthStatistics => ({
  month: name,
  solve_count: 10,
  dnf_count: mean_ms === null ? 10 : 0,
  mean_ms,
  best_ms: mean_ms,
});

describe('compareMonths', () => {
  it('compares each month with the one before that has a time', () => {
    const months = [
      month('2026-12', 20_000),
      month('2026-11', null),
      month('2026-09', 23_500),
      month('2026-08', 22_000),
    ];

    expect(compareMonths(months).map(({ change }) => change)).toEqual([
      -3_500,
      undefined,
      1_500,
      undefined,
    ]);
  });
});

describe('monthsSummary', () => {
  it.each([
    [20_000, 22_400, 'December is 2.4 seconds faster than November 2025.'],
    [22_400, 20_000, 'December is 2.4 seconds slower than November 2025.'],
    [20_000, 20_010, 'December is as fast as November 2025.'],
  ])('compares the newest with the oldest one', (newest, oldest, text) => {
    const months = [
      month('2026-12', newest),
      month('2026-10', 30_000),
      month('2025-11', oldest),
      month('2025-10', null),
    ];
    expect(monthsSummary(months, NOW)).toBe(text);
  });

  it('has nothing to compare in one month', () => {
    expect(monthsSummary([], NOW)).toBeNull();
    expect(monthsSummary([month('2026-12', 20_000), month('2026-11', null)], NOW)).toBeNull();
  });
});
