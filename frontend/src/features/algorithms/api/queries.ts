import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

import type { BestTime, CaseAttempts, CaseMark, ChosenMoves, SlowCase } from './types';

/** These queries begin with it, so a saved attempt can refresh them together. */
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

/** The cases that the user is learning or has learned. */
export const marksQuery = () =>
  queryOptions({
    queryKey: ['algorithms', 'marks'],
    queryFn: async ({ signal }) => {
      const { items } = await apiRequest<{ items: CaseMark[] }>('/algorithms/marks', { signal });
      return items;
    },
  });

/** The cases that the user solves with other moves than the usual ones. */
export const choicesQuery = () =>
  queryOptions({
    queryKey: ['algorithms', 'choices'],
    queryFn: async ({ signal }) => {
      const { items } = await apiRequest<{ items: ChosenMoves[] }>('/algorithms/choices', {
        signal,
      });
      return items;
    },
  });

/** Up to five cases that take the user longest, slowest first. */
export const slowestCasesQuery = () =>
  queryOptions({
    queryKey: [...ATTEMPTS, 'slowest'],
    queryFn: async ({ signal }) => {
      const { items } = await apiRequest<{ items: SlowCase[] }>('/algorithms/slowest', { signal });
      return items;
    },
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
