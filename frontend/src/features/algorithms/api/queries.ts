import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

import type { BestTime, CaseAttempts } from './types';

/** Both queries begin with it, so a saved attempt can refresh them together. */
const ATTEMPTS = ['algorithms', 'attempts'] as const;

/** How many attempts the page of a case shows. */
export const LAST_ATTEMPTS = 12;

/** The newest attempts of the user at one case. */
export const attemptsQuery = (caseId: string) =>
  queryOptions({
    queryKey: [...ATTEMPTS, caseId],
    queryFn: ({ signal }) =>
      apiRequest<CaseAttempts>(`/algorithms/${caseId}/attempts?limit=${LAST_ATTEMPTS}`, {
        signal,
      }),
  });

/** The best time of every case that the user has tried, by its id. */
export const bestTimesQuery = () =>
  queryOptions({
    queryKey: [...ATTEMPTS, 'best'],
    queryFn: async ({ signal }) => {
      const { items } = await apiRequest<{ items: BestTime[] }>('/algorithms/best-times', {
        signal,
      });
      return items;
    },
  });
