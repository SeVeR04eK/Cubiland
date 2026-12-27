import { formatNumber } from '@/shared/i18n';
import { ph, plural, t } from '@lingui/core/macro';

import { formatTime } from '@/features/solving';
import { numberWord } from '@/shared/lib/numberWords';

import type { Achievement, AchievementId } from '../api/achievementsApi';

interface AchievementContent {
  name: string;
  /** What it asks for, without the full stop. */
  task: string | ((target: number) => string);
  /** What the cube learns with it. */
  pattern: { name: string; moves: string };
}

export const ACHIEVEMENTS: Record<AchievementId, AchievementContent> = {
  FIRST_SOLVE: {
    name: t`First solve`,
    task: t`Time and save one solve`,
    pattern: { name: t`Checkerboard`, moves: 'M2 E2 S2' },
  },
  OFF_THE_GROUND: {
    name: t`Off the ground`,
    task: t`Finish lesson 1, Notation`,
    pattern: { name: t`Six spots`, moves: "U D' R L' F B' U D'" },
  },
  SUB_60: {
    name: t`Sub 60`,
    task: t`Solve the cube in under a minute`,
    pattern: { name: t`Cube in a cube`, moves: "F L F U' R U F2 L2 U' L' B D' B' L2 U" },
  },
  CENTURY: {
    name: t`Century`,
    task: t`Save 100 solves`,
    pattern: { name: t`Vertical stripes`, moves: "F U F R L2 B D' R D2 L D' B R2 L F U F" },
  },
  SHARP_EYE: {
    name: t`Sharp eye`,
    task: t`Name ten cases right in one drill`,
    pattern: { name: t`Four spots`, moves: "F2 B2 U D' R2 L2 U D'" },
  },
  SUB_30: {
    name: t`Sub 30`,
    task: t`Solve the cube in under 30 seconds`,
    pattern: {
      name: t`Superflip`,
      moves: "U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2",
    },
  },
  PLL_COMPLETE: {
    name: t`Full PLL`,
    task: t`Time the moves of all 21 PLL cases`,
    pattern: { name: t`Six Ts`, moves: "F2 R2 U2 F' B D2 L2 F B" },
  },
  FIVE_HUNDRED: {
    name: t`Half a thousand`,
    task: t`Save 500 solves`,
    pattern: { name: t`Plus and minus`, moves: 'U2 R2 L2 U2 R2 L2' },
  },
  BEGINNER_GRADUATE: {
    name: t`Beginner graduate`,
    task: (target) => t`Finish all ${numberWord(target)} lessons of Beginner 3×3×3`,
    pattern: {
      name: t`Cube in a cube in a cube`,
      moves: "U' L' U' F' R2 B' R F U B2 U B' L U' F U R F'",
    },
  },
  SUB_20: {
    name: t`Sub 20`,
    task: t`Solve the cube in under 20 seconds`,
    pattern: { name: t`Anaconda`, moves: "L U B' U' R L' B R' F B' D R D' F'" },
  },
  OLL_COMPLETE: {
    name: t`Full OLL`,
    task: t`Time the moves of all 57 OLL cases`,
    pattern: {
      name: t`Gift box`,
      moves: "U B2 R2 B2 L2 F2 R2 D' F2 L2 B F' L F2 D U' R2 F' L' R'",
    },
  },
  THOUSAND: {
    name: t`Thousand`,
    task: t`Save 1,000 solves`,
    pattern: { name: t`Tetris`, moves: "L R F B U' D' L' R'" },
  },
  SUB_15: {
    name: t`Sub 15`,
    task: t`Solve the cube in under 15 seconds`,
    pattern: { name: t`Python`, moves: "F2 R' B' U R' L F' L F' B D' R B L2" },
  },
  SUB_10: {
    name: t`Sub 10`,
    task: t`Solve the cube in under 10 seconds`,
    pattern: { name: t`Six crosses`, moves: "R2 L' D F2 R' D' R' L U' D R D B2 R' U D2" },
  },
};

/** Undefined for one that a newer version of the API knows. */
export const achievementName = (id: string): string | undefined =>
  (ACHIEVEMENTS as Record<string, AchievementContent>)[id]?.name;

export function taskOf({ achievement, target }: Achievement): string {
  const { task } = ACHIEVEMENTS[achievement];
  return typeof task === 'string' ? task : task(target);
}

type Earned = Achievement & { earned_at: string };

/** The earned achievements, oldest first. */
export function earnedOf(items: Achievement[]): Earned[] {
  return items
    .filter((item): item is Earned => item.earned_at !== null)
    .toSorted((a, b) => Date.parse(a.earned_at) - Date.parse(b.earned_at));
}

/** The next one of each kind. "Sub 20" says little to someone who works on "Sub 60". */
export function nextOf(items: Achievement[]): Achievement[] {
  const open = items.filter((item) => item.earned_at === null);
  return open.filter((item) => open.find(({ unit }) => unit === item.unit) === item);
}

/** How far the user is: "87 of 100 solves", "Best so far 58.41". */
export function progressText({ unit, current, target }: Achievement): string {
  const reached = formatNumber(current ?? 0);
  switch (unit) {
    case 'SOLVES':
      return plural(target, { one: `${reached} of # solve`, other: `${reached} of # solves` });
    case 'LESSONS':
      return plural(target, { one: `${reached} of # lesson`, other: `${reached} of # lessons` });
    case 'ANSWERS':
      return t`${reached} of ${ph({ target: formatNumber(target) })} right`;
    case 'CASES':
      return plural(target, { one: `${reached} of # case`, other: `${reached} of # cases` });
    case 'MILLISECONDS':
      return current === null
        ? t`No time yet`
        : t`Best so far ${ph({ time: formatTime(current) })}`;
  }
}
