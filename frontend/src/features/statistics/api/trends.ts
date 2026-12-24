import { queryOptions } from '@tanstack/react-query';

import type { StatisticsResult } from '@/features/solving';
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
  /** The average of 12 that ends with the last solve; null with too few of them. */
  ao12: StatisticsResult | null;
}

/**
 * The solves of one session, or with null every solve, oldest first and in at
 * most 100 points. The key starts like those of the other statistics, so that
 * they are dropped together.
 */
export const trendsQuery = (sessionId: string | null) =>
  queryOptions({
    queryKey: ['statistics', 'trends', sessionId],
    queryFn: ({ signal }) =>
      apiRequest<{ points: TrendPoint[] }>(
        `/statistics/trends${sessionId === null ? '' : `?session_id=${encodeURIComponent(sessionId)}`}`,
        { signal },
      ),
  });
