import { type Decimals, formatTime } from '@/features/solving';

/** A time in a sentence. Only below a minute it needs a unit to be read as one. */
export const inWords = (ms: number, decimals: Decimals) =>
  `${formatTime(ms, decimals)}${ms < 60_000 ? ' s' : ''}`;

const mean = (times: readonly number[]) =>
  times.reduce((sum, time) => sum + time, 0) / times.length;

/** What ten times in a row say, and what to do with it. */
export function whatTheTimesSay(times: readonly number[], decimals: Decimals): string {
  const best = `The best was ${inWords(Math.min(...times), decimals)}.`;
  const half = Math.floor(times.length / 2);
  const change = mean(times.slice(0, half)) - mean(times.slice(-half));
  // Less than a tenth of a second is chance.
  if (change >= 100) {
    return `${best} The second half was ${inWords(change, decimals)} faster than the first.`;
  }
  return change <= -100
    ? `${best} You became slower towards the end, so rest your hands before the next ten.`
    : `${best} The second half was as fast as the first.`;
}
