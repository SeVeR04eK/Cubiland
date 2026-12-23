import { type QueryClient, queryOptions } from '@tanstack/react-query';

import { fetchRecentSolves, fetchSessions } from './solvingApi';
import type { Page, Solve } from './types';

/** Two rows of five in the session panel. */
export const RECENT_SOLVES = 10;

export const sessionsQuery = () =>
  queryOptions({ queryKey: ['solve-sessions'], queryFn: ({ signal }) => fetchSessions(signal) });

export const recentSolvesQuery = (sessionId: string) =>
  queryOptions({
    queryKey: ['solves', 'recent', sessionId],
    queryFn: ({ signal }) => fetchRecentSolves(sessionId, RECENT_SOLVES, signal),
  });

/**
 * Shows a solve the API just answered with at once, then loads the lists that
 * contain it again.
 */
export function showSavedSolve(queryClient: QueryClient, solve: Solve): void {
  queryClient.setQueryData<Page<Solve>>(
    recentSolvesQuery(solve.session_id).queryKey,
    (page) =>
      page && {
        items: [solve, ...page.items.filter((item) => item.id !== solve.id)]
          .sort((a, b) => Date.parse(b.solved_at) - Date.parse(a.solved_at))
          .slice(0, RECENT_SOLVES),
        pagination: {
          ...page.pagination,
          total: page.pagination.total + (page.items.some((item) => item.id === solve.id) ? 0 : 1),
        },
      },
  );
  void queryClient.invalidateQueries({ queryKey: ['solves'] });
  void queryClient.invalidateQueries({ queryKey: ['solve-sessions'] });
}
