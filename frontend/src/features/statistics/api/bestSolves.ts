import { queryOptions } from '@tanstack/react-query';

import type { Metric, Penalty, StatisticsResult } from '@/features/solving';
import { apiRequest } from '@/services/api';

export interface SolveOfAverage {
  id: string;
  session_id: string;
  duration_ms: number;
  penalty: Penalty;
  scramble: string | null;
  solved_at: string;
  /** Among the fastest or slowest solves, which do not count. */
  is_left_out: boolean;
}

interface BestSolves {
  /** null with too few solves. */
  result: StatisticsResult | null;
  /** All of one session, oldest first. */
  solves: SolveOfAverage[];
}

/**
 * The solves of the best average in one session, or with null in any. The key
 * makes a changed solve load them again.
 */
export const bestSolvesQuery = (metric: Metric, sessionId: string | null = null) =>
  queryOptions({
    queryKey: ['statistics', 'best-solves', metric, sessionId],
    queryFn: ({ signal }) =>
      apiRequest<BestSolves>(
        `/statistics/times/${metric}/best${sessionId === null ? '' : `?session_id=${encodeURIComponent(sessionId)}`}`,
        { signal },
      ),
  });
