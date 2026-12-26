import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';
import { localTimeZone } from '@/shared/lib/timeZone';

export interface MonthStatistics {
  /** Such as "2026-12". */
  month: string;
  solve_count: number;
  dnf_count: number;
  /** null when every solve is a DNF. */
  mean_ms: number | null;
  best_ms: number | null;
}

/** The months with solves of one session, or with null of all, the newest first. */
export const monthsQuery = (sessionId: string | null) =>
  queryOptions({
    queryKey: ['statistics', 'months', sessionId],
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({ time_zone: localTimeZone() });
      if (sessionId !== null) query.set('session_id', sessionId);
      return apiRequest<{ months: MonthStatistics[] }>(`/statistics/months?${query}`, { signal });
    },
  });
