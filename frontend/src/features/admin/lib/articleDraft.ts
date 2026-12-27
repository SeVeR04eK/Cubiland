import type { AdminArticle, ArticleDetails } from '../api/newsApi';

// As in the backend: news/domain/entities/article.py.
export const ARTICLE_LIMITS = { title: 120, text: 10_000, sourceName: 100, sourceUrl: 500 };

/** An article while it is written. Its source has two fields that can be empty. */
export interface ArticleDraft {
  title: string;
  text: string;
  sourceName: string;
  sourceUrl: string;
}

export type ArticleProblems = Partial<Record<keyof ArticleDraft, string>>;

export const draftOfArticle = (article?: AdminArticle): ArticleDraft => ({
  title: article?.title ?? '',
  text: article?.text ?? '',
  sourceName: article?.source?.name ?? '',
  sourceUrl: article?.source?.url ?? '',
});

export function detailsOfArticle(draft: ArticleDraft): ArticleDetails {
  const name = draft.sourceName.trim();
  const url = draft.sourceUrl.trim();
  return {
    title: draft.title.trim(),
    text: draft.text.trim(),
    source: name || url ? { name, url } : null,
  };
}

/** What keeps the article from being saved, in the order of the fields. */
export function problemsOfArticle(draft: ArticleDraft): ArticleProblems {
  const { title, text, source } = detailsOfArticle(draft);
  const problems: ArticleProblems = {};
  if (!title) problems.title = 'Enter a title.';
  if (!text) problems.text = 'Write a text.';
  if (source && !source.name) problems.sourceName = 'Say whose page this is.';
  if (source && !isWebAddress(source.url)) {
    problems.sourceUrl = 'Enter a whole address, such as https://example.com/news.';
  }
  return problems;
}

const isWebAddress = (url: string) =>
  /^https?:\/\/[^\s/]\S*$/.test(url) && URL.canParse(url) && new URL(url).hostname !== '';
