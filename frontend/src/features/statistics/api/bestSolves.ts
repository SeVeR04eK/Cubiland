import { queryOptions } from '@tanstack/react-query';

import type { Penalty, StatisticsResult, StatisticsTimes } from '@/features/solving';
import { apiRequest } from '@/services/api';

export type Metric = StatisticsTimes['metrics'][number]['metric'];

export interface SolveOfAverage {
  id: string;
  session_id: string;
  duration_ms: number;
  penalty: Penalty;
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

/** The solves of a best average. The key makes a changed solve load them again. */
export const bestSolvesQuery = (metric: Metric) =>
  queryOptions({
    queryKey: ['statistics', 'best-solves', metric],
    queryFn: ({ signal }) => apiRequest<BestSolves>(`/statistics/times/${metric}/best`, { signal }),
  });
