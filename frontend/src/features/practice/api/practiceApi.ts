import { type QueryClient, queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

import type { DrillResult, NewDrillResult } from './types';

/** Saves a result. Sending it again returns the stored one, unchanged. */
export function saveDrillResult(result: NewDrillResult): Promise<DrillResult> {
  return apiRequest<DrillResult>('/practice/results', { method: 'POST', body: result });
}

/** The newest result of each drill that the user has finished. */
export const latestResultsQuery = () =>
  queryOptions({
    queryKey: ['practice', 'latest'],
    queryFn: async ({ signal }) => {
      const { items } = await apiRequest<{ items: DrillResult[] }>('/practice/results/latest', {
        signal,
      });
      return items;
    },
  });

/** Shows a saved result among the latest ones, unless there is a newer one. */
export function showSavedResult(queryClient: QueryClient, saved: DrillResult): void {
  const { queryKey } = latestResultsQuery();
  const results = queryClient.getQueryData(queryKey);
  if (!results) {
    // They may be on their way, asked for before this one was saved.
    void queryClient.invalidateQueries({ queryKey });
    return;
  }
  const known = results.find(({ drill }) => drill === saved.drill);
  if (known && Date.parse(known.finished_at) > Date.parse(saved.finished_at)) return;
  queryClient.setQueryData(queryKey, [...results.filter((result) => result !== known), saved]);
}
