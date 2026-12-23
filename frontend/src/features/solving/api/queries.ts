import { infiniteQueryOptions, type QueryClient, queryOptions } from '@tanstack/react-query';

import { fetchSessions, fetchSolve, fetchSolves } from './solvingApi';
import type { Page, Solve } from './types';

/** Two rows of five in the session panel. */
export const RECENT_SOLVES = 10;

/** What the history loads at a time. */
export const HISTORY_PAGE = 50;

export const sessionsQuery = () =>
  queryOptions({ queryKey: ['solve-sessions'], queryFn: ({ signal }) => fetchSessions(signal) });

export const recentSolvesQuery = (sessionId: string) =>
  queryOptions({
    queryKey: ['solves', 'recent', sessionId],
    queryFn: ({ signal }) => fetchSolves({ sessionId, limit: RECENT_SOLVES }, signal),
  });

const HISTORY_KEY = ['solves', 'history'];

/** The solves of one session, or of all with null, loaded part by part. */
export const historyQuery = (sessionId: string | null) =>
  infiniteQueryOptions({
    queryKey: [...HISTORY_KEY, sessionId],
    queryFn: ({ pageParam, signal }) =>
      fetchSolves({ sessionId, limit: HISTORY_PAGE, offset: pageParam }, signal),
    initialPageParam: 0,
    getNextPageParam: ({ items, pagination }, pages) => {
      // Counted, because the solves after a deleted one move up.
      const loaded = pages.reduce((count, page) => count + page.items.length, 0);
      return items.length > 0 && loaded < pagination.total ? loaded : undefined;
    },
  });

export const solveQuery = (solveId: string) =>
  queryOptions({
    queryKey: ['solves', 'detail', solveId],
    queryFn: ({ signal }) => fetchSolve(solveId, signal),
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

/** Changes every loaded page that belongs to a list with this solve, and loads the lists again. */
function changeLists(
  queryClient: QueryClient,
  { session_id }: Solve,
  changePage: (page: Page<Solve>) => Page<Solve>,
): void {
  queryClient.setQueryData(
    recentSolvesQuery(session_id).queryKey,
    (page) => page && changePage(page),
  );
  for (const list of [session_id, null]) {
    queryClient.setQueryData(
      historyQuery(list).queryKey,
      (data) => data && { ...data, pages: data.pages.map(changePage) },
    );
  }
  void queryClient.invalidateQueries({ queryKey: ['solves'] });
}

/** Shows a changed solve wherever it is listed. */
export function showChangedSolve(queryClient: QueryClient, solve: Solve): void {
  queryClient.setQueryData(solveQuery(solve.id).queryKey, solve);
  changeLists(queryClient, solve, ({ items, pagination }) => ({
    items: items.map((item) => (item.id === solve.id ? solve : item)),
    pagination,
  }));
}

/**
 * Takes a deleted solve out of every list. It counts towards the total of each
 * page, also of those that do not show it.
 */
export function forgetSolve(queryClient: QueryClient, solve: Solve): void {
  queryClient.removeQueries({ queryKey: solveQuery(solve.id).queryKey });
  changeLists(queryClient, solve, ({ items, pagination }) => ({
    items: items.filter((item) => item.id !== solve.id),
    pagination: { ...pagination, total: pagination.total - 1 },
  }));
  void queryClient.invalidateQueries({ queryKey: ['solve-sessions'] });
}

/** Drops the loaded solves of a deleted session, which are deleted as well. */
export function forgetSessionSolves(queryClient: QueryClient, sessionId: string): void {
  queryClient.removeQueries({ queryKey: recentSolvesQuery(sessionId).queryKey });
  queryClient.removeQueries({ queryKey: HISTORY_KEY });
}
