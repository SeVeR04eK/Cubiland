import { queryOptions } from '@tanstack/react-query';

import type { Metric, StatisticsResult } from '@/features/solving';
import { apiRequest } from '@/services/api';

/** The names of the averages in a trend: "mo3", "ao5" and so on. */
export type AverageName = Lowercase<Exclude<Metric, 'SINGLE'>>;

/**
 * Solves in a row, or a single one while there are few. Each average ends with the
 * last solve; it is null with too few of them.
 */
export interface TrendPoint extends Record<AverageName, StatisticsResult | null> {
  first_solved_at: string;
  last_solved_at: string;
  solve_count: number;
  dnf_count: number;
  /** null when every solve is a DNF. */
  mean_ms: number | null;
  best_ms: number | null;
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
