import { describe, expect, it } from 'vitest';

import { course } from '../test/fixtures';
import { courseToContinue } from './course';

/** A course of two lessons with the days on which they were completed. */
function entry(id: string, ...completed: number[]) {
  const lessons = [0, 1].map((index) => {
    const at = completed[index] ? `2026-12-${completed[index]}T10:00:00Z` : null;
    return {
      lesson_id: `${id}-${index}`,
      status: at ? ('COMPLETED' as const) : ('NOT_STARTED' as const),
      started_at: at,
      completed_at: at,
      is_locked: index > completed.length,
    };
  });
  return {
    course: { ...course, id, lesson_count: 2 },
    progress: {
      course_id: id,
      lesson_count: 2,
      completed_lesson_count: completed.length,
      next_lesson_id: lessons[completed.length]?.lesson_id ?? null,
      lessons,
    },
    isClosed: false,
  };
}

describe('courseToContinue', () => {
  const [untouched, older, newer] = [entry('new'), entry('older', 10), entry('newer', 12)];
  const done = entry('done', 14, 15);
  const closed = { ...entry('closed'), isClosed: true };

  it.each([
    ['the course used last', [untouched, older, newer], newer],
    ['the next of the catalog once that is completed', [done, untouched, older], untouched],
    ['the first of the catalog without any progress', [untouched, entry('second')], untouched],
    ['the course completed last when none is left', [entry('early', 11, 12), done], done],
    ['none that needs Premium', [{ ...newer, isClosed: true }, untouched], untouched],
    ['the course completed last when only Premium is left', [done, closed], done],
    ['one that needs Premium when there is no other', [closed], closed],
  ])('is %s', (_, entries, expected) => {
    expect(courseToContinue(entries)).toBe(expected);
  });

  it('is a course with lessons, also when its progress could not be loaded', () => {
    const empty = { course: { ...course, lesson_count: 0 }, progress: undefined, isClosed: false };
    const unknown = { course, progress: undefined, isClosed: false };

    expect(courseToContinue([empty, unknown])).toBe(unknown);
    expect(courseToContinue([empty])).toBeUndefined();
  });
});
