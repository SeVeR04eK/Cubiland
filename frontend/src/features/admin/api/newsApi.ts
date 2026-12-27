import { queryOptions } from '@tanstack/react-query';

import type { Source } from '@/features/news';
import { apiRequest } from '@/services/api';

export interface AdminArticleSummary {
  id: string;
  title: string;
  is_published: boolean;
  /** Both are null until it is published for the first time, and then stay. */
  slug: string | null;
  published_at: string | null;
  updated_at: string;
}

export interface ArticleDetails {
  title: string;
  text: string;
  source: Source | null;
}

export type AdminArticle = AdminArticleSummary & ArticleDetails;

const NEWS = '/admin/news';
export const ADMIN_NEWS = ['admin', 'news'];

/** Drafts first, then the newest. */
export const adminNewsQuery = () =>
  queryOptions({
    queryKey: [...ADMIN_NEWS, 'all'],
    queryFn: async ({ signal }) =>
      (await apiRequest<{ items: AdminArticleSummary[] }>(NEWS, { signal })).items,
  });

export const adminArticleQuery = (id: string) =>
  queryOptions({
    queryKey: [...ADMIN_NEWS, 'article', id],
    queryFn: ({ signal }) => apiRequest<AdminArticle>(`${NEWS}/${id}`, { signal }),
  });

export const createArticle = (body: ArticleDetails) =>
  apiRequest<AdminArticle>(NEWS, { method: 'POST', body });

/** `basedOn` is when the text that the author has changed was saved. */
export const changeArticle = (id: string, details: ArticleDetails, basedOn: string) =>
  apiRequest<AdminArticle>(`${NEWS}/${id}`, {
    method: 'PUT',
    body: { ...details, based_on: basedOn },
  });

export const setArticleStatus = (id: string, action: 'publish' | 'unpublish') =>
  apiRequest<AdminArticle>(`${NEWS}/${id}/${action}`, { method: 'POST' });

export const deleteArticle = (id: string) =>
  apiRequest<void>(`${NEWS}/${id}`, { method: 'DELETE' });
