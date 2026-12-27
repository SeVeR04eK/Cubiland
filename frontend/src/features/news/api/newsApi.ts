import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

export interface Source {
  name: string;
  url: string;
}

export interface Article {
  /** Names the article in addresses. */
  slug: string;
  title: string;
  /** An empty line begins a new paragraph. */
  text: string;
  /** Null for news of Cubiland itself. */
  source: Source | null;
  published_at: string;
}

interface ArticleList {
  items: Article[];
  pagination: { limit: number; offset: number; total: number };
}

export const NEWS_KEY = ['news'];
export const ARTICLES_ON_A_PAGE = 10;

/** The newest first. The first page is 1. */
export const newsQuery = (page: number) =>
  queryOptions({
    queryKey: [...NEWS_KEY, 'page', page],
    queryFn: ({ signal }) => {
      const offset = (page - 1) * ARTICLES_ON_A_PAGE;
      return apiRequest<ArticleList>(`/news?limit=${ARTICLES_ON_A_PAGE}&offset=${offset}`, {
        signal,
      });
    },
  });

export const articleQuery = (slug: string) =>
  queryOptions({
    queryKey: [...NEWS_KEY, 'article', slug],
    queryFn: ({ signal }) => apiRequest<Article>(`/news/${encodeURIComponent(slug)}`, { signal }),
  });
