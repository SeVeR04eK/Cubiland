import { type Decimals, formatTime } from '@/features/solving';

/** A time in a sentence. Only below a minute it needs a unit to be read as one. */
export const inWords = (ms: number, decimals: Decimals) =>
  `${formatTime(ms, decimals)}${ms < 60_000 ? ' s' : ''}`;

/** Less than a tenth of a second is chance. */
const NOTABLE_MS = 100;

export const mean = (times: readonly number[]) =>
  times.reduce((sum, time) => sum + time, 0) / times.length;

/** What ten times in a row say, and what to do with it. */
export function whatTheTimesSay(times: readonly number[], decimals: Decimals): string {
  const best = `The best was ${inWords(Math.min(...times), decimals)}.`;
  const half = Math.floor(times.length / 2);
  const change = mean(times.slice(0, half)) - mean(times.slice(-half));
  if (change >= NOTABLE_MS) {
    return `${best} The second half was ${inWords(change, decimals)} faster than the first.`;
  }
  return change <= -NOTABLE_MS
    ? `${best} You became slower towards the end, so rest your hands before the next ten.`
    : `${best} The second half was as fast as the first.`;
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
  return gain(best) >= NOTABLE_MS
    ? `${best.name} improved the most: ${inWords(gain(best), decimals)} faster than before.`
    : 'No case was faster than before. One at a time, ten times each, is easier for the hands.';
}
