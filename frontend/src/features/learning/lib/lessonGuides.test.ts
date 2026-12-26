import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves } from '@/shared/lib/cubeState';

import { LESSON_IDS } from './lessonCubes';
import { lessonGuide } from './lessonGuides';

describe('lessonGuide', () => {
  // The moves are those of the lessons in backend/content/courses.
  it.each([
    ['secondLayer', ["U R U' R' U' F' U F", "U' L' U L U F U' F'"]],
    ['yellowCross', ["F R U R' U' F'"]],
    ['yellowFace', ["R U R' U R U2 R'"]],
    ['cornerPlacement', ["R' F R' B2 R F' R' B2 R2"]],
    ['edgePlacement', ["R U' R U R U R U' R' U' R2"]],
  ] as const)('begins the moves of %s where they lead to its cube', (lesson, passages) => {
    const { cube, start } = lessonGuide(LESSON_IDS[lesson]);
    const starts = 'U' in start ? [start] : start;

    expect(starts.map((state, index) => cubeStateFromMoves(passages[index]!, state))).toEqual(
      passages.map(() => cube.state),
    );
  });

  it('shows the cases that the lessons describe', () => {
    const start = (lesson: keyof typeof LESSON_IDS) => {
      const { start: found } = lessonGuide(LESSON_IDS[lesson]);
      return 'U' in found ? found : found[0];
    };

    // A line from left to right.
    expect(start('yellowCross').U).toBe('XXXYYYXXX');
    // One yellow corner, at the front left.
    expect([...start('yellowFace').U].map((sticker, place) => sticker === 'Y' && place)).toEqual([
      ...[false, 1, false],
      ...[3, 4, 5],
      ...[6, 7, false],
    ]);
    // A pair at the back.
    expect(start('cornerPlacement').B.slice(0, 3)).toBe('OXO');
    // A finished side at the back, and the front edge belongs to the right.
    expect(start('edgePlacement').B).toBe('B'.repeat(9));
    expect(start('edgePlacement').F.slice(0, 3)).toBe('GOG');
  });

  it('gives a lesson that it does not know a plain cube', () => {
    expect(lessonGuide('unknown').isResult).toBe(false);
  });
});
