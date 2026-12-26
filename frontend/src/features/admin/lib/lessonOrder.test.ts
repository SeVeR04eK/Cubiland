import { describe, expect, it } from 'vitest';

import { lessonOf, sectionOf } from '../test/fixtures';
import { moved, moveLesson } from './lessonOrder';

describe('moved', () => {
  it('swaps an item with its neighbour', () => {
    expect(moved(['a', 'b', 'c'], 1, 'up')).toEqual(['b', 'a', 'c']);
    expect(moved(['a', 'b', 'c'], 1, 'down')).toEqual(['a', 'c', 'b']);
  });

  it('knows the ends of the list', () => {
    expect(moved(['a', 'b'], 0, 'up')).toBeNull();
    expect(moved(['a', 'b'], 1, 'down')).toBeNull();
    expect(moved(['a', 'b'], -1, 'down')).toBeNull();
  });
});

describe('moveLesson', () => {
  const sections = [
    sectionOf('first', [lessonOf('a'), lessonOf('b')]),
    sectionOf('empty', []),
    sectionOf('last', [lessonOf('c'), lessonOf('d')]),
  ];

  it('moves a lesson within its section', () => {
    expect(moveLesson(sections, 'a', 'down')).toEqual({ sectionId: 'first', ids: ['b', 'a'] });
  });

  it('moves a lesson over the border of its section', () => {
    expect(moveLesson(sections, 'b', 'down')).toEqual({ sectionId: 'empty', ids: ['b'] });
    expect(moveLesson(sections.toSpliced(1, 1), 'c', 'up')).toEqual({
      sectionId: 'first',
      ids: ['a', 'b', 'c'],
    });
    expect(moveLesson(sections.toSpliced(1, 1), 'b', 'down')).toEqual({
      sectionId: 'last',
      ids: ['b', 'c', 'd'],
    });
  });

  it('has no place before the first and after the last lesson', () => {
    expect(moveLesson(sections, 'a', 'up')).toBeNull();
    expect(moveLesson(sections, 'd', 'down')).toBeNull();
    expect(moveLesson(sections, 'unknown', 'down')).toBeNull();
  });
});
