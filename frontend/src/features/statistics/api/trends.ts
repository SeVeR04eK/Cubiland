import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

/** Solves in a row, or a single one while there are few. */
export interface TrendPoint {
  first_solved_at: string;
  last_solved_at: string;
  solve_count: number;
  dnf_count: number;
  /** null when every solve is a DNF. */
  mean_ms: number | null;
  best_ms: number | null;
}

/**
 * Every solve of the user, oldest first and in at most 100 points. The key
 * starts like those of the other statistics, so that they are dropped together.
 */
export const trendsQuery = () =>
  queryOptions({
    queryKey: ['statistics', 'trends'],
    queryFn: ({ signal }) => apiRequest<{ points: TrendPoint[] }>('/statistics/trends', { signal }),
  });
