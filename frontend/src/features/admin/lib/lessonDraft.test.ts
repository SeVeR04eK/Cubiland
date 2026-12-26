import { describe, expect, it } from 'vitest';

import type { LessonBlock } from '@/features/learning';

import { fullLesson } from '../test/fixtures';
import { detailsOf, draftOf, fieldOf, newDraft, problemsOf } from './lessonDraft';

/** A lesson with one block, and what is wrong with that block. */
function check(block: LessonBlock) {
  const draft = draftOf(fullLesson({ content: { version: 1, objective: 'x', blocks: [block] } }));
  const key = draft.blocks[0]!.key;
  const problems = Object.entries(problemsOf(draft));
  return {
    stored: detailsOf(draft).content.blocks[0],
    fields: problems.map(([field]) => field.replace(fieldOf(key, ''), '')),
  };
}

describe('lesson draft', () => {
  it('leaves a stored lesson as it is', () => {
    const { title, content } = fullLesson();
    const draft = draftOf({ title, content });

    expect(detailsOf(draft)).toEqual({ title, content });
    expect(problemsOf(draft)).toEqual({});
  });

  it('names everything that is missing, in the order of the page', () => {
    const draft = newDraft();
    expect(Object.keys(problemsOf(draft))).toEqual([
      'title',
      'objective',
      fieldOf(draft.blocks[0]!.key, 'text'),
    ]);
    expect(problemsOf({ ...draft, blocks: [] })).toHaveProperty('blocks');
  });

  it('tidies moves, and accepts only notation', () => {
    const moves = (notation: string) => check({ type: 'moves', notation, description: 'x' });
    expect(moves(" R  U’ r2 M' x ").stored).toMatchObject({ notation: "R U' r2 M' x" });
    expect(moves('R U').fields).toEqual([]);
    for (const wrong of ['', 'RU', 'R3', 'Q', 'R, U', 'R '.repeat(150)]) {
      expect(moves(wrong).fields).toEqual(['notation']);
    }
  });

  it('drops the empty lines of a list', () => {
    const list = (items: string[]) => check({ type: 'list', style: 'ordered', items });
    expect(list([' One ', '', 'Two', ' ']).stored).toMatchObject({ items: ['One', 'Two'] });
    expect(list(['', ' ']).fields).toEqual(['items']);
    expect(list(['x'.repeat(2001)]).fields).toEqual(['items']);
  });

  it('takes only pictures of the site, with a description', () => {
    const image = (src: string, alt = 'A cross', caption: string | null = ' ') =>
      check({ type: 'image', src, alt, caption });
    expect(image('/lessons/cfop/cross.svg').stored).toMatchObject({ caption: null });
    expect(image('/lessons/cfop/cross.svg').fields).toEqual([]);
    expect(image('/lessons/cfop/cross.svg', ' ').fields).toEqual(['alt']);
    for (const src of ['https://example.com/a.png', '/lessons/../a.png', '/lessons/cfop/a.gif']) {
      expect(image(src).fields).toEqual(['src']);
    }
  });

  it('limits the length of a text', () => {
    expect(check({ type: 'paragraph', text: 'x'.repeat(2000) }).fields).toEqual([]);
    expect(check({ type: 'paragraph', text: 'x'.repeat(2001) }).fields).toEqual(['text']);
  });
});
