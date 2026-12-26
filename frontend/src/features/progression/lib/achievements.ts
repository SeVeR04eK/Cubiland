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
    name: 'First solve',
    task: 'Time and save one solve',
    pattern: { name: 'Checkerboard', moves: 'M2 E2 S2' },
  },
  OFF_THE_GROUND: {
    name: 'Off the ground',
    task: 'Finish lesson 1, Notation',
    pattern: { name: 'Six spots', moves: "U D' R L' F B' U D'" },
  },
  SUB_60: {
    name: 'Sub 60',
    task: 'Solve the cube in under a minute',
    pattern: { name: 'Cube in a cube', moves: "F L F U' R U F2 L2 U' L' B D' B' L2 U" },
  },
  CENTURY: {
    name: 'Century',
    task: 'Save 100 solves',
    pattern: { name: 'Vertical stripes', moves: "F U F R L2 B D' R D2 L D' B R2 L F U F" },
  },
  SHARP_EYE: {
    name: 'Sharp eye',
    task: 'Name ten cases right in one drill',
    pattern: { name: 'Four spots', moves: "F2 B2 U D' R2 L2 U D'" },
  },
  SUB_30: {
    name: 'Sub 30',
    task: 'Solve the cube in under 30 seconds',
    pattern: {
      name: 'Superflip',
      moves: "U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2",
    },
  },
  PLL_COMPLETE: {
    name: 'Full PLL',
    task: 'Time the moves of all 21 PLL cases',
    pattern: { name: 'Six Ts', moves: "F2 R2 U2 F' B D2 L2 F B" },
  },
  FIVE_HUNDRED: {
    name: 'Half a thousand',
    task: 'Save 500 solves',
    pattern: { name: 'Plus and minus', moves: 'U2 R2 L2 U2 R2 L2' },
  },
  BEGINNER_GRADUATE: {
    name: 'Beginner graduate',
    task: (target) => `Finish all ${numberWord(target)} lessons of Beginner 3×3×3`,
    pattern: {
      name: 'Cube in a cube in a cube',
      moves: "U' L' U' F' R2 B' R F U B2 U B' L U' F U R F'",
    },
  },
  SUB_20: {
    name: 'Sub 20',
    task: 'Solve the cube in under 20 seconds',
    pattern: { name: 'Anaconda', moves: "L U B' U' R L' B R' F B' D R D' F'" },
  },
  OLL_COMPLETE: {
    name: 'Full OLL',
    task: 'Time the moves of all 57 OLL cases',
    pattern: { name: 'Gift box', moves: "U B2 R2 B2 L2 F2 R2 D' F2 L2 B F' L F2 D U' R2 F' L' R'" },
  },
  THOUSAND: {
    name: 'Thousand',
    task: 'Save 1,000 solves',
    pattern: { name: 'Tetris', moves: "L R F B U' D' L' R'" },
  },
  SUB_15: {
    name: 'Sub 15',
    task: 'Solve the cube in under 15 seconds',
    pattern: { name: 'Python', moves: "F2 R' B' U R' L F' L F' B D' R B L2" },
  },
  SUB_10: {
    name: 'Sub 10',
    task: 'Solve the cube in under 10 seconds',
    pattern: { name: 'Six crosses', moves: "R2 L' D F2 R' D' R' L U' D R D B2 R' U D2" },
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
  const reached = (current ?? 0).toLocaleString('en-GB');
  const of = `${reached} of ${target.toLocaleString('en-GB')}`;
  switch (unit) {
    case 'SOLVES':
      return `${of} solves`;
    case 'LESSONS':
      return `${of} ${target === 1 ? 'lesson' : 'lessons'}`;
    case 'ANSWERS':
      return `${of} right`;
    case 'CASES':
      return `${of} cases`;
    case 'MILLISECONDS':
      return current === null ? 'No time yet' : `Best so far ${formatTime(current)}`;
  }
}
