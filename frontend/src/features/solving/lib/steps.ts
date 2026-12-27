import { t } from '@lingui/core/macro';

import type { TimerSettings } from '@/features/settings';

import type { TimedSolve } from '../api/types';

/** In how many steps the timer divides a solve. */
export const STEP_COUNTS: Record<TimerSettings['timed_steps'], number> = {
  OFF: 1,
  CROSS_F2L_LL: 3,
  CROSS_F2L_OLL_PLL: 4,
};

const NAMES: Record<number, string[]> = {
  3: [t`Cross`, 'F2L', t`Last layer`],
  4: [t`Cross`, 'F2L', 'OLL', 'PLL'],
};

/** What so many steps are called. Another timer can have divided a solve differently. */
export const stepNames = (count: number): string[] =>
  NAMES[count] ?? Array.from({ length: count }, (_, index) => t`Step ${index + 1}`);

/** How long the steps took that ended at these times, one after the other. */
export const lengthsOf = (ends: readonly number[]): number[] =>
  ends.map((end, index) => end - (ends[index - 1] ?? 0));

/** How long each step of a solve took. There are none if only the solve was timed. */
export const stepTimes = ({
  duration_ms,
  step_ends_ms,
}: Pick<TimedSolve, 'duration_ms' | 'step_ends_ms'>): number[] =>
  step_ends_ms ? lengthsOf([...step_ends_ms, duration_ms]) : [];
