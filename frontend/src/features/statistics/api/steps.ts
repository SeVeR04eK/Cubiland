import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

export interface StepStatistics {
  /** At most 100: the newest ones with as many steps as the newest that has any. */
  solve_count: number;
  /** In the order of the solve. Empty without solves that have steps. */
  steps: { mean_ms: number; best_ms: number }[];
}

/** How long each step of a solve takes, in one session or with null in all. */
export const stepsQuery = (sessionId: string | null) =>
  queryOptions({
    queryKey: ['statistics', 'steps', sessionId],
    queryFn: ({ signal }) =>
      apiRequest<StepStatistics>(
        `/statistics/steps${sessionId === null ? '' : `?session_id=${encodeURIComponent(sessionId)}`}`,
        { signal },
      ),
  });
