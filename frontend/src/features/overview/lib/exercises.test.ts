import { describe, expect, it } from 'vitest';

import { CFOP_LESSON_IDS, type CourseEntry, LESSON_IDS } from '@/features/learning';

import { exercisesFrom } from './exercises';

/** A course of a user who has completed the lessons with these ids. */
const entry = (courseId: string, ...lessonIds: string[]) =>
  ({
    course: { id: courseId },
    progress: { lessons: lessonIds.map((id) => ({ lesson_id: id, status: 'COMPLETED' })) },
  }) as unknown as CourseEntry;
/** The beginner course of a user who has completed these lessons. */
const entries = (...lessons: (keyof typeof LESSON_IDS)[]) => [
  entry('course-1', ...lessons.map((lesson) => LESSON_IDS[lesson])),
];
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

  it('leaves out those of a course that needs Premium', () => {
    const cfop = { ...entry('course-2', CFOP_LESSON_IDS.planTheCross), isClosed: true };

    expect(exercisesFrom([cfop])).toEqual([]);
  });

  it('begins with those of the CFOP course for those who have come that far', () => {
    const cfop = entry('course-2', CFOP_LESSON_IDS.fourSteps, CFOP_LESSON_IDS.planTheCross);

    expect(
      exercisesFrom([...entries('notation', 'fullSolve'), cfop]).map(({ title }) => title),
    ).toEqual(['Three planned crosses', 'One whole solve', "R U R' U', six times"]);
  });
});
