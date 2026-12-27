import { queryOptions } from '@tanstack/react-query';

import {
  type Metric,
  type Penalty,
  type SolveSource,
  sourceQuery,
  type StatisticsResult,
} from '@/features/solving';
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
 * The solves of the best average of a session, or of any with a cube. The key
 * makes a changed solve load them again.
 */
export const bestSolvesQuery = (metric: Metric, source: SolveSource) =>
  queryOptions({
    queryKey: ['statistics', 'best-solves', metric, source],
    queryFn: ({ signal }) =>
      apiRequest<BestSolves>(
        `/statistics/times/${metric}/best?${new URLSearchParams(sourceQuery(source))}`,
        { signal },
      ),
  });
