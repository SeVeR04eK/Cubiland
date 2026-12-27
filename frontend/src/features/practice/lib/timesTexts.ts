import { t } from '@lingui/core/macro';

import { type Decimals, formatTime } from '@/features/solving';

/** A time in a sentence. Only below a minute it needs a unit to be read as one. */
export function inWords(ms: number, decimals: Decimals): string {
  const time = formatTime(ms, decimals);
  return ms < 60_000 ? t`${time} s` : time;
}

/** Less than a tenth of a second is chance. */
const NOTABLE_MS = 100;

export const mean = (times: readonly number[]) =>
  times.reduce((sum, time) => sum + time, 0) / times.length;

/** What ten times in a row say, and what to do with it. */
export function whatTheTimesSay(times: readonly number[], decimals: Decimals): string {
  const bestTime = inWords(Math.min(...times), decimals);
  const best = t`The best was ${bestTime}.`;
  const half = Math.floor(times.length / 2);
  const change = mean(times.slice(0, half)) - mean(times.slice(-half));
  if (change >= NOTABLE_MS) {
    const gain = inWords(change, decimals);
    return `${best} ${t`The second half was ${gain} faster than the first.`}`;
  }
  return change <= -NOTABLE_MS
    ? `${best} ${t`You became slower towards the end, so rest your hands before the next ten.`}`
    : `${best} ${t`The second half was as fast as the first.`}`;
}

/** A slow case, with its mean time in the drill and before it. */
export interface ComparedCase {
  name: string;
  nowMs: number;
  usualMs: number;
}

/** What became of the slowest cases. There is at least one. */
export function whatTheCasesSay(cases: readonly ComparedCase[], decimals: Decimals): string {
  const gain = ({ usualMs, nowMs }: ComparedCase) => usualMs - nowMs;
  const best = cases.reduce((first, other) => (gain(other) > gain(first) ? other : first));
  const difference = inWords(gain(best), decimals);
  return gain(best) >= NOTABLE_MS
    ? t`${best.name} improved the most: ${difference} faster than before.`
    : t`No case was faster than before. One at a time, ten times each, is easier for the hands.`;
}
