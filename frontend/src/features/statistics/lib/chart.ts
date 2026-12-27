import { plural, t } from '@lingui/core/macro';

import { formatTime } from '@/features/solving';
import { numberWord } from '@/shared/lib/numberWords';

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
/** The lines of a large chart leave enough room between them for this many steps. */
const MOST_STEPS = 5;
/** How far below the lowest line there is room for a time, in parts of the height. */
const ROOM_BELOW = 0.13;

/**
 * The lines of the time axis, at round times and none above them all. The
 * fastest time can lie a little below the lowest one.
 */
export function timeTicks(values: readonly number[], mostSteps = MOST_STEPS): number[] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  for (const step of NICE_STEPS) {
    // Equal times still need a scale that says something about them.
    if (step < max / 200) continue;
    let low = Math.round(min / step) * step;
    const high = Math.max(low + step, Math.ceil(max / step) * step);
    if (low - min > ROOM_BELOW * (high - low)) low -= step;
    const steps = Math.round((high - low) / step);
    if (steps <= mostSteps) return Array.from({ length: steps + 1 }, (_, i) => low + i * step);
  }
  // Longer than the largest step allows: whole hours that still reach the slowest time.
  const step = Math.ceil(max / mostSteps / HOUR) * HOUR;
  return Array.from({ length: mostSteps + 1 }, (_, i) => i * step);
}

/**
 * The times without a few very slow ones, such as that of a timer that nobody
 * stopped. They would press all the others together.
 */
export function usualTimes(values: readonly number[]): number[] {
  const usual = values.toSorted((a, b) => a - b)[Math.ceil(values.length * 0.9) - 1]!;
  return values.filter((time) => time <= 2 * usual);
}

/** "50", "9.5" or "1:30", with only the decimals that the step needs. */
export function formatTick(ms: number, step: number): string {
  return formatTime(ms, step % SECOND === 0 ? 0 : step % 100 === 0 ? 1 : 2);
}

/**
 * Which points to write the date under: the first, and then always the next one
 * on another day, once at least a `most`th of all points lies between them.
 */
export function labelledPoints(labels: readonly string[], most: number): number[] {
  const shown: number[] = [];
  labels.forEach((label, index) => {
    const last = shown.at(-1);
    const isFar = last === undefined || index - last >= labels.length / most;
    if (isFar && label !== labels[index - 1]) shown.push(index);
  });
  return shown;
}

const STICKER_SIZES = [1, 2, 5];

/** How many solves a sticker stands for, so that the highest pile is not too high. */
export function solvesPerSticker(highest: number, mostStickers: number): number {
  for (let power = 1; ; power *= 10) {
    const size = STICKER_SIZES.find((digit) => highest <= digit * power * mostStickers);
    if (size !== undefined) return size * power;
  }
}

const UNITS = [
  {
    ms: HOUR,
    inWords: (count: number, word = numberWord(count)) =>
      plural(count, { one: `${word} hour`, other: `${word} hours` }),
  },
  {
    ms: MINUTE,
    inWords: (count: number, word = numberWord(count)) =>
      plural(count, { one: `${word} minute`, other: `${word} minutes` }),
  },
  {
    ms: SECOND,
    inWords: (count: number, word = numberWord(count)) =>
      plural(count, { one: `${word} second`, other: `${word} seconds` }),
  },
];

/** The size of a range in words: "five seconds", "one minute" or "0.2 seconds". */
export function formatStep(ms: number): string {
  if (ms === SECOND / 2) return t`half a second`;
  const unit = UNITS.find((item) => ms >= item.ms);
  if (unit) return unit.inWords(ms / unit.ms);
  const seconds = ms / SECOND;
  return t`${seconds} seconds`;
}
