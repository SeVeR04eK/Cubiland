import { queryOptions } from '@tanstack/react-query';

import { type SolveSource, sourceQuery } from '@/features/solving';
import { apiRequest } from '@/services/api';

export interface StepStatistics {
  /** At most 100: the newest ones with as many steps as the newest that has any. */
  solve_count: number;
  /** In the order of the solve. Empty without solves that have steps. */
  steps: { mean_ms: number; best_ms: number }[];
}

/** How long each step of a solve takes, in a session or with a cube. */
export const stepsQuery = (source: SolveSource) =>
  queryOptions({
    queryKey: ['statistics', 'steps', source],
    queryFn: ({ signal }) =>
      apiRequest<StepStatistics>(`/statistics/steps?${new URLSearchParams(sourceQuery(source))}`, {
        signal,
      }),
  });
