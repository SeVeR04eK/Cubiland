import { type Decimals, formatTime } from '@/features/solving';

const STEPS = [10, 20, 50, 100, 200, 500];
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
/** Steps between two lines that are easy to read, in milliseconds. */
const NICE_STEPS = [
  ...STEPS,
  ...[1, 2, 5, 10, 15, 30].map((seconds) => seconds * SECOND),
  ...[1, 2, 5, 10, 15, 30].map((minutes) => minutes * MINUTE),
  ...[1, 2, 4, 6].map((hours) => hours * HOUR),
];

/** "42.81 s" or "1:02.45". */
export function formatDuration(ms: number, decimals: Decimals): string {
  const time = formatTime(ms, decimals);
  return ms < MINUTE ? `${time} s` : time;
}

/** The lines of the time axis: five or six at round times, around all values. */
export function timeTicks(values: readonly number[]): number[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  // Equal times still need a scale, and the fastest one room for its label.
  const range = Math.max(max - min, max * 0.05, 100);
  const low = Math.max(0, min - range * 0.25);
  const high = max + range * 0.1;
  const step = NICE_STEPS.find((nice) => nice * 5 >= high - low) ?? NICE_STEPS.at(-1)!;
  const ticks = [];
  for (let tick = Math.floor(low / step) * step; ; tick += step) {
    ticks.push(tick);
    if (tick >= high) return ticks;
  }
}

/** "50 s", "9.5 s" or "1:30", with only the decimals that the step needs. */
export function formatTick(ms: number, step: number): string {
  const decimals = step % SECOND === 0 ? 0 : step % 100 === 0 ? 1 : 2;
  const text = formatTime(ms, decimals);
  return ms < MINUTE ? `${text} s` : text;
}

/** Up to `most` positions of `count`, evenly spread from the first to the last. */
export function spread(count: number, most: number): number[] {
  const shown = Math.max(1, Math.min(count, most));
  if (shown === 1) return count > 0 ? [0] : [];
  return Array.from({ length: shown }, (_, index) =>
    Math.round((index * (count - 1)) / (shown - 1)),
  );
}
