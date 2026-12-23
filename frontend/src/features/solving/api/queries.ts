import {
  type InfiniteData,
  infiniteQueryOptions,
  type QueryClient,
  queryOptions,
} from '@tanstack/react-query';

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
    getNextPageParam: ({ items, pagination }) => {
      const next = pagination.offset + items.length;
      return items.length > 0 && next < pagination.total ? next : undefined;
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

/** Changes the loaded solves in every list, and loads the lists again. */
function changeSolves(queryClient: QueryClient, change: (solves: Solve[]) => Solve[]): void {
  const changePage = ({ items, pagination }: Page<Solve>): Page<Solve> => {
    const changed = change(items);
    const total = pagination.total - (items.length - changed.length);
    return { items: changed, pagination: { ...pagination, total } };
  };
  queryClient.setQueriesData<Page<Solve>>(
    { queryKey: ['solves', 'recent'] },
    (page) => page && changePage(page),
  );
  queryClient.setQueriesData<InfiniteData<Page<Solve>>>(
    { queryKey: HISTORY_KEY },
    (data) => data && { ...data, pages: data.pages.map(changePage) },
  );
  void queryClient.invalidateQueries({ queryKey: ['solves'] });
}

/** Shows a changed solve wherever it is listed. */
export function showChangedSolve(queryClient: QueryClient, solve: Solve): void {
  queryClient.setQueryData(solveQuery(solve.id).queryKey, solve);
  changeSolves(queryClient, (solves) =>
    solves.map((item) => (item.id === solve.id ? solve : item)),
  );
}

/** Takes a deleted solve out of every list. */
export function forgetSolve(queryClient: QueryClient, solveId: string): void {
  queryClient.removeQueries({ queryKey: solveQuery(solveId).queryKey });
  changeSolves(queryClient, (solves) => solves.filter((item) => item.id !== solveId));
  void queryClient.invalidateQueries({ queryKey: ['solve-sessions'] });
}

/** Drops the loaded solves of a deleted session, which are deleted as well. */
export function forgetSessionSolves(queryClient: QueryClient, sessionId: string): void {
  queryClient.removeQueries({ queryKey: recentSolvesQuery(sessionId).queryKey });
  queryClient.removeQueries({ queryKey: HISTORY_KEY });
}
