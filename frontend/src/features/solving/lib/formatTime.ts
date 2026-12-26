import type { TimedSolve } from '../api/types';

const PENALTY_MS = 2_000;

/** The longest solve the API accepts, a day; only a forgotten timer gets there. */
export const MAX_DURATION_MS = 86_400_000;

type MeasuredTime = Pick<TimedSolve, 'duration_ms' | 'penalty'>;

/** Digits after the point. */
export type Decimals = 0 | 1 | 2 | 3;

/**
 * Formats a time like "9.87", "48.61" or "1:02.45". Digits that are not shown
 * are cut off, not rounded, as in competitions.
 */
export function formatTime(ms: number, decimals: Decimals = 2): string {
  const perSecond = 10 ** decimals;
  const units = Math.floor((ms * perSecond) / 1000);
  const fraction = decimals === 0 ? '' : `.${String(units % perSecond).padStart(decimals, '0')}`;
  const total = Math.floor(units / perSecond);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const seconds = total % 60;

  const twoDigits = (value: number) => String(value).padStart(2, '0');
  if (hours > 0) return `${hours}:${twoDigits(minutes)}:${twoDigits(seconds)}${fraction}`;
  if (minutes > 0) return `${minutes}:${twoDigits(seconds)}${fraction}`;
  return `${seconds}${fraction}`;
}

/** The time that counts, in milliseconds and with the penalty; null for a DNF. */
export function resultMs({ duration_ms, penalty }: MeasuredTime): number | null {
  if (penalty === 'DNF') return null;
  return penalty === 'PLUS_TWO' ? duration_ms + PENALTY_MS : duration_ms;
}

/** The time that counts: with +2 s and a "+" after it, or "DNF". */
export function formatResult(
  { duration_ms, penalty }: MeasuredTime,
  decimals: Decimals = 2,
): string {
  if (penalty === 'DNF') return 'DNF';
  if (penalty === 'PLUS_TWO') return `${formatTime(duration_ms + PENALTY_MS, decimals)}+`;
  return formatTime(duration_ms, decimals);
}

/** The measured time within a sentence: "48.61 s" or "1:02.45". */
export function formatMeasured(
  { duration_ms }: Pick<TimedSolve, 'duration_ms'>,
  decimals: Decimals = 2,
): string {
  const time = formatTime(duration_ms, decimals);
  return duration_ms < 60_000 ? `${time} s` : time;
}
