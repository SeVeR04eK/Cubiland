import { countOf } from '@/shared/lib/countOf';
import type { CubeState } from '@/shared/lib/cubeState';
import { numberWordCapital } from '@/shared/lib/numberWords';
import { STICKER_COLORS } from '@/shared/ui';

import type { Achievements, Level } from '../api/achievementsApi';

const STICKERS = 9;

/** The face of each level, and where it is on a cube with white on top. */
export const LEVEL_FACES = [
  { name: 'white', face: 'U', color: STICKER_COLORS.W },
  { name: 'green', face: 'F', color: STICKER_COLORS.G },
  { name: 'red', face: 'R', color: STICKER_COLORS.R },
  { name: 'blue', face: 'B', color: STICKER_COLORS.B },
  { name: 'orange', face: 'L', color: STICKER_COLORS.O },
  { name: 'yellow', face: 'D', color: STICKER_COLORS.Y },
] as const satisfies readonly { name: string; face: keyof CubeState; color: string }[];

export const faceOf = (level: Level) => LEVEL_FACES[level.level - 1]!;

/** How many of the nine stickers of a level are in place. */
export function stickersOf(level: Level, stars: number): number {
  const count = Math.floor((stars - level.starts_at) / level.stars_per_sticker);
  return Math.min(STICKERS, Math.max(0, count));
}

export const isComplete = ({ levels, stars }: Achievements) =>
  levels.every((level) => stickersOf(level, stars) === STICKERS);

/** What the next stars do: "Five more place the last white sticker, and …". */
export function nextSticker(achievements: Achievements): string {
  const { stars, levels, level: number } = achievements;
  if (isComplete(achievements)) return 'Every sticker is in place. Your cube is complete.';

  const level = levels[number - 1]!;
  const count = stickersOf(level, stars);
  const missing = level.starts_at + (count + 1) * level.stars_per_sticker - stars;
  const next = levels[number];
  const which = count === STICKERS - 1 ? 'last' : count === 0 ? 'first' : 'next';
  const sticker = `${numberWordCapital(missing)}${stars > 0 ? ' more' : ''} ${
    missing === 1 ? 'places' : 'place'
  } the ${which} ${faceOf(level).name} sticker`;
  if (which !== 'last') return `${sticker}.`;
  return next
    ? `${sticker}, and level ${next.level} starts on ${faceOf(next).name}.`
    : `${sticker}, and your cube is complete.`;
}

/** "You have 40 stars." */
export const starsText = (stars: number) =>
  `You have ${stars === 0 ? 'no stars yet' : countOf(stars, 'star')}.`;
