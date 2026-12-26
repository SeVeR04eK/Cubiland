import { METRICS, type StatisticsTimes } from '@/features/solving';
import { formatLongDay, isToday } from '@/shared/lib/formatDate';
import { numberWordCapital } from '@/shared/lib/numberWords';

import type { TrendPoint } from '../api/trends';

/** How the average of 12 has changed from the first one to the last. */
export interface Progress {
  from: number;
  to: number;
  /** When the first one was reached. */
  since: string;
  /** There is one average of 12 so far, so there is nothing to compare it with. */
  isFirst: boolean;
}

/** null without an average of 12 that has a time. */
export function progressOf(points: readonly TrendPoint[]): Progress | null {
  const averages = points.flatMap(({ ao12, last_solved_at }) =>
    ao12 === null || ao12.time_ms === null ? [] : [{ time: ao12.time_ms, at: last_solved_at }],
  );
  const [first, last] = [averages[0], averages.at(-1)];
  if (!first || !last) return null;
  return { from: first.time, to: last.time, since: first.at, isFirst: averages.length === 1 };
}

/** "17 seconds", "2.4 seconds" or "3 minutes"; null for next to nothing. */
export function amountOf(ms: number): string | null {
  const tenths = Math.round(ms / 100);
  if (tenths === 0) return null;
  if (ms >= 120_000) return `${Math.round(ms / 60_000)} minutes`;
  const seconds = tenths < 100 ? tenths / 10 : Math.round(ms / 1_000);
  return seconds === 1 ? '1 second' : `${seconds} seconds`;
}

/** What the solves show, such as "17 seconds faster since 7 December". */
export function progressTitle({ from, to, since, isFirst }: Progress, now = new Date()): string {
  if (isFirst) return 'Your first average of 12';
  const amount = amountOf(Math.abs(from - to));
  // The date stays on one line.
  const day = formatLongDay(since, now).replaceAll(' ', '\u00a0');
  const startedToday = isToday(since, now);
  if (amount === null) {
    return `As fast as ${startedToday ? 'earlier today' : `on ${day}`}`;
  }
  const when = startedToday ? 'today' : `since ${day}`;
  return `${amount} ${to < from ? 'faster' : 'slower'} ${when}`;
}

/**
 * What to look forward to, such as "One more solve for your first average of
 * 5". The solves are those of one session, because an average never has others.
 */
export function nextAverageTitle(metrics: StatisticsTimes['metrics'], solveCount: number): string {
  const next =
    METRICS.find(({ metric }) => !metrics.find((item) => item.metric === metric)?.best) ??
    METRICS.at(-1)!;
  const missing = Math.max(1, next.solves - solveCount);
  const name = next.metric === 'MO3' ? 'mean of 3' : `average of ${next.solves}`;
  return `${numberWordCapital(missing)} more ${missing === 1 ? 'solve' : 'solves'} for your first ${name}`;
}
