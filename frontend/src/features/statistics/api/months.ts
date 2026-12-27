import { queryOptions } from '@tanstack/react-query';

import { type SolveSource, sourceQuery } from '@/features/solving';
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

/** The months with solves of a session or a cube, the newest first. */
export const monthsQuery = (source: SolveSource) =>
  queryOptions({
    queryKey: ['statistics', 'months', source],
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({ time_zone: localTimeZone(), ...sourceQuery(source) });
      return apiRequest<{ months: MonthStatistics[] }>(`/statistics/months?${query}`, { signal });
    },
  });
