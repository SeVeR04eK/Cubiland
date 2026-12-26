import { describe, expect, it } from 'vitest';

import { type CourseEntry, LESSON_IDS } from '@/features/learning';

import { exercisesFrom } from './exercises';

/** The beginner course of a user who has completed these lessons. */
const entries = (...lessons: (keyof typeof LESSON_IDS)[]) =>
  [
    {
      course: { id: 'course-1' },
      progress: {
        lessons: lessons.map((lesson) => ({ lesson_id: LESSON_IDS[lesson], status: 'COMPLETED' })),
      },
    },
  ] as unknown as CourseEntry[];
const titles = (...lessons: (keyof typeof LESSON_IDS)[]) =>
  exercisesFrom(entries(...lessons)).map(({ title }) => title);

describe('exercisesFrom', () => {
  it('has nothing to practise before the first lesson', () => {
    expect(titles()).toEqual([]);
  });

  it('leaves out those of the first lessons when there are more than three', () => {
    expect(
      titles('notation', 'whiteCross', 'firstLayerCorners', 'secondLayer', 'yellowCross'),
    ).toEqual([
      'Two layers, three times',
      'The first layer, three times',
      'White cross, three times',
    ]);
    expect(titles('secondLayer', 'yellowFace', 'fullSolve', 'whiteCross')).toEqual([
      'One whole solve',
      'The yellow face, three times',
      'Two layers, three times',
    ]);
    expect(titles('whiteCross', 'firstLayerCorners', 'secondLayer', 'yellowFace')).toEqual([
      'The yellow face, three times',
      'Two layers, three times',
      'The first layer, three times',
    ]);
  });
});
