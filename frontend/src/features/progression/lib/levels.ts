import { ph, plural, t } from '@lingui/core/macro';

import type { CubeState } from '@/shared/lib/cubeState';
import { numberWordCapital } from '@/shared/lib/numberWords';
import { STICKER_COLORS } from '@/shared/ui';

import type { Achievements, Level } from '../api/achievementsApi';

const STICKERS = 9;

/** The face of each level, and where it is on a cube with white on top. */
export const LEVEL_FACES = [
  { name: t`white`, face: 'U', color: STICKER_COLORS.W },
  { name: t`green`, face: 'F', color: STICKER_COLORS.G },
  { name: t`red`, face: 'R', color: STICKER_COLORS.R },
  { name: t`blue`, face: 'B', color: STICKER_COLORS.B },
  { name: t`orange`, face: 'L', color: STICKER_COLORS.O },
  { name: t`yellow`, face: 'D', color: STICKER_COLORS.Y },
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
  if (isComplete(achievements)) return t`Every sticker is in place. Your cube is complete.`;

  const level = levels[number - 1]!;
  const count = stickersOf(level, stars);
  const missing = level.starts_at + (count + 1) * level.stars_per_sticker - stars;
  const next = levels[number];
  const word = numberWordCapital(missing);
  const amount = stars > 0 ? t`${word} more` : word;
  const color = faceOf(level).name;
  if (count === 0) {
    return plural(missing, {
      one: `${amount} places the first ${color} sticker.`,
      other: `${amount} place the first ${color} sticker.`,
    });
  }
  if (count < STICKERS - 1) {
    return plural(missing, {
      one: `${amount} places the next ${color} sticker.`,
      other: `${amount} place the next ${color} sticker.`,
    });
  }
  const sticker = plural(missing, {
    one: `${amount} places the last ${color} sticker`,
    other: `${amount} place the last ${color} sticker`,
  });
  return next
    ? t`${sticker}, and level ${next.level} starts on ${ph({ color: faceOf(next).name })}.`
    : t`${sticker}, and your cube is complete.`;
}

/** "You have 40 stars." */
export const starsText = (stars: number) =>
  plural(stars, {
    0: 'You have no stars yet.',
    one: 'You have # star.',
    other: 'You have # stars.',
  });
