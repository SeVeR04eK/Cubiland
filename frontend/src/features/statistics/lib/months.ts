import { t } from '@lingui/core/macro';

import { formatMonth } from '@/shared/lib/formatDate';

import type { MonthStatistics } from '../api/months';
import { amountOf } from './progress';

export interface ComparedMonth extends MonthStatistics {
  /** How much slower it is than the month before that has a time; undefined for the first. */
  change: number | undefined;
}

/** Each month with the one before, both newest first. A month of DNFs has no mean to compare. */
export function compareMonths(months: readonly MonthStatistics[]): ComparedMonth[] {
  return months.map((month, index) => {
    const before = months.slice(index + 1).find(({ mean_ms }) => mean_ms !== null)?.mean_ms;
    return {
      ...month,
      change: month.mean_ms === null || before == null ? undefined : month.mean_ms - before,
    };
  });
}

/**
 * What the months show, such as "December is 2.4 seconds faster than July."; null with
 * fewer than two months that have a time.
 */
export function monthsSummary(months: readonly MonthStatistics[], now = new Date()): string | null {
  const timed = months.flatMap(({ month, mean_ms }) =>
    mean_ms === null ? [] : [{ name: formatMonth(month, 'long', now), mean: mean_ms }],
  );
  const [newest, oldest] = [timed[0], timed.at(-1)];
  if (!newest || !oldest || newest === oldest) return null;
  const amount = amountOf(Math.abs(newest.mean - oldest.mean));
  if (amount === null) return t`${newest.name} is as fast as ${oldest.name}.`;
  return newest.mean < oldest.mean
    ? t`${newest.name} is ${amount} faster than ${oldest.name}.`
    : t`${newest.name} is ${amount} slower than ${oldest.name}.`;
}
