import { ph, plural, t } from '@lingui/core/macro';

import type { Goal, GoalKind, StatisticsTimes } from '../api/types';
import { formatTime } from './formatTime';

/** In the order in which they are shown. */
export const GOALS: readonly { kind: GoalKind; label: string }[] = [
  { kind: 'SINGLE', label: t`Single` },
  { kind: 'AO5', label: t`Average of 5` },
  { kind: 'AO12', label: t`Average of 12` },
  { kind: 'AO100', label: t`Average of 100` },
  { kind: 'SOLVES_A_DAY', label: t`Solves a day` },
];

/** A target as it was typed: with thousandths only if it has any. */
export const formatTarget = (ms: number) => formatTime(ms, ms % 10 === 0 ? 2 : 3);

/** The goal in words, such as "Average of 12 under 20.00". */
export function goalTitle({ kind, target }: Goal): string {
  if (kind === 'SOLVES_A_DAY') {
    return plural(target, { one: '# solve a day', other: '# solves a day' });
  }
  const { label } = GOALS.find((goal) => goal.kind === kind)!;
  return t`${label} under ${ph({ time: formatTarget(target) })}`;
}

/** What the user has done so far. Each is undefined while it is not known. */
export interface Achieved {
  /** The best times of all sessions. */
  times?: StatisticsTimes;
  solvesToday?: number;
}

/**
 * How far the user is from a goal, in milliseconds or solves; 0 once it is reached.
 * Null without a time yet, and undefined while it is not known.
 */
export function distanceTo(
  { kind, target }: Goal,
  { times, solvesToday }: Achieved,
): number | null | undefined {
  if (kind === 'SOLVES_A_DAY') {
    return solvesToday === undefined ? undefined : Math.max(0, target - solvesToday);
  }
  if (!times) return undefined;
  const best = times.metrics.find(({ metric }) => metric === kind)?.best?.time_ms;
  if (best == null) return null;
  // The same time is not faster yet.
  return best < target ? 0 : Math.max(1, best - target);
}
