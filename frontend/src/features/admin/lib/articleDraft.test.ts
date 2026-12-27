import { describe, expect, it } from 'vitest';

import { type ArticleDraft, detailsOfArticle, problemsOfArticle } from './articleDraft';

const draft = (changes: Partial<ArticleDraft> = {}): ArticleDraft => ({
  title: ' A new record ',
  text: 'It took 2.76 seconds.\n',
  sourceName: '',
  sourceUrl: '',
  ...changes,
});

describe('an article that is written', () => {
  it('has a source only if one is entered', () => {
    expect(detailsOfArticle(draft())).toEqual({
      title: 'A new record',
      text: 'It took 2.76 seconds.',
      source: null,
    });
    const source = { sourceName: 'Example', sourceUrl: ' https://example.com ' };
    expect(detailsOfArticle(draft(source)).source).toEqual({
      name: 'Example',
      url: 'https://example.com',
    });
  });

  it('needs a title and a text', () => {
    expect(problemsOfArticle(draft())).toEqual({});
    expect(Object.keys(problemsOfArticle(draft({ title: ' ', text: '\n' })))).toEqual([
      'title',
      'text',
    ]);
  });

  it('needs both parts of a source', () => {
    expect(Object.keys(problemsOfArticle(draft({ sourceName: 'Example' })))).toEqual(['sourceUrl']);
    expect(Object.keys(problemsOfArticle(draft({ sourceUrl: 'https://example.com' })))).toEqual([
      'sourceName',
    ]);
  });

  it.each(['example.com', 'javascript:alert(1)', 'https://', 'https://a b', 'ftp://example.com'])(
    'refuses %s as an address',
    (sourceUrl) => {
      expect(problemsOfArticle(draft({ sourceName: 'Example', sourceUrl }))).toHaveProperty(
        'sourceUrl',
      );
    },
  );
});
