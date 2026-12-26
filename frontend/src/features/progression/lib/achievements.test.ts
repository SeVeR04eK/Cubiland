import { describe, expect, it } from 'vitest';

import { type CubeState, cubeStateFromMoves, FACES, SOLVED_CUBE } from '@/shared/lib/cubeState';

import { achievements } from '../test/fixtures';
import { ACHIEVEMENTS, earnedOf, nextOf, progressText, taskOf } from './achievements';

const names = (items: { achievement: string }[]) => items.map(({ achievement }) => achievement);
const stateOf = (moves: string) => cubeStateFromMoves(moves);
/** The colours of a face as letters in the order in which they appear, so "AAABBBAAA". */
const shapeOf = (state: CubeState, face: keyof CubeState) => {
  const colors = [...new Set(state[face])];
  return [...state[face]].map((color) => 'ABCDEF'[colors.indexOf(color)]).join('');
};

describe('the patterns', () => {
  it('are all different and none leaves the cube solved', () => {
    const states = Object.values(ACHIEVEMENTS).map(({ pattern }) =>
      JSON.stringify(stateOf(pattern.moves)),
    );

    expect(new Set([...states, JSON.stringify(SOLVED_CUBE)]).size).toBe(states.length + 1);
  });

  it.each([
    ['FIRST_SOLVE', ['ABABABABA']],
    ['OFF_THE_GROUND', ['AAAABAAAA']],
    ['SUB_10', ['ABABBBABA']],
    ['CENTURY', ['AAAAAAAAA', 'ABCABCABC']],
    ['SHARP_EYE', ['AAAAAAAAA', 'AAAABAAAA']],
    ['FIVE_HUNDRED', ['AAAAAAAAA', 'AAABBBAAA', 'ABABBBABA']],
  ] as const)('of %s looks as its name says', (achievement, shapes) => {
    const state = stateOf(ACHIEVEMENTS[achievement].pattern.moves);

    expect([...new Set(FACES.map((face) => shapeOf(state, face)))].toSorted()).toEqual(shapes);
  });
});

describe('earnedOf', () => {
  it('lists what the user has, oldest first', () => {
    const { items } = achievements({
      FIRST_SOLVE: '2026-12-03T10:00:00Z',
      SUB_60: '2026-12-05T10:00:00Z',
      OFF_THE_GROUND: '2026-12-01T10:00:00Z',
    });

    expect(names(earnedOf(items))).toEqual(['OFF_THE_GROUND', 'FIRST_SOLVE', 'SUB_60']);
  });
});

describe('nextOf', () => {
  it('shows only the next one of each kind', () => {
    const { items } = achievements({ FIRST_SOLVE: '2026-12-03T10:00:00Z' });

    expect(names(nextOf(items))).toEqual([
      'OFF_THE_GROUND',
      'SUB_60',
      'CENTURY',
      'SHARP_EYE',
      'PLL_COMPLETE',
    ]);
  });

  it('is empty when everything is earned', () => {
    const all = achievements().items.map((item) => ({ ...item, earned_at: '2026-12-03' }));

    expect(nextOf(all)).toEqual([]);
  });
});

describe('progressText', () => {
  const { items } = achievements({}, { SOLVES: 1_250, MILLISECONDS: 58_410, CASES: 4 });
  const text = (achievement: string) =>
    progressText(items.find((item) => item.achievement === achievement)!);

  it.each([
    ['CENTURY', '1,250 of 100 solves'],
    ['THOUSAND', '1,250 of 1,000 solves'],
    ['SUB_30', 'Best so far 58.41'],
    ['OFF_THE_GROUND', '0 of 1 lesson'],
    ['BEGINNER_GRADUATE', '0 of 9 lessons'],
    ['SHARP_EYE', '0 of 10 right'],
    ['PLL_COMPLETE', '4 of 21 cases'],
  ])('says how far %s is', (achievement, expected) => {
    expect(text(achievement)).toBe(expected);
  });

  it('says that there is no time yet', () => {
    expect(progressText(achievements().items.find(({ unit }) => unit === 'MILLISECONDS')!)).toBe(
      'No time yet',
    );
  });
});

describe('taskOf', () => {
  it('knows how many lessons the course has', () => {
    const graduate = achievements().items.find(
      ({ achievement }) => achievement === 'BEGINNER_GRADUATE',
    )!;

    expect(taskOf(graduate)).toBe('Finish all nine lessons of Beginner 3×3×3');
    expect(taskOf({ ...graduate, target: 3 })).toBe('Finish all three lessons of Beginner 3×3×3');
  });
});
