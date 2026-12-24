import { infiniteQueryOptions, type QueryClient, queryOptions } from '@tanstack/react-query';

import { byNewest, calculateMean } from '../lib/averages';
import { resultMs } from '../lib/formatTime';
import { localDay } from '../lib/localDay';
import { fetchOverview, fetchSessions, fetchSolve, fetchSolves, fetchTimes } from './solvingApi';
import type { Page, Solve } from './types';

/** As many as the longest average needs, and the most the API gives at once. */
export const RECENT_SOLVES = 100;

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

/** The newest solves of all sessions, as many as the overview lists. */
export const latestSolvesQuery = () =>
  queryOptions({
    queryKey: ['solves', 'latest'],
    queryFn: ({ signal }) => fetchSolves({ sessionId: null, limit: 3 }, signal),
  });

/** How many solves the user has saved today, in any session. */
export const solvesTodayQuery = () =>
  queryOptions({
    queryKey: ['solves', 'today'],
    queryFn: async ({ signal }) => {
      // Asked for here and not in the key, so that loading it again after
      // midnight counts the new day.
      const period = localDay();
      const page = await fetchSolves({ sessionId: null, limit: 1, period }, signal);
      return page.pagination.total;
    },
  });

export const solveQuery = (solveId: string) =>
  queryOptions({
    queryKey: ['solves', 'detail', solveId],
    queryFn: ({ signal }) => fetchSolve(solveId, signal),
  });

/** Everything that is calculated from saved solves. */
const STATISTICS_KEY = ['statistics'];

/** Personal best and mean of one session, or of all solves with null. */
export const overviewQuery = (sessionId: string | null) =>
  queryOptions({
    queryKey: [...STATISTICS_KEY, 'overview', sessionId],
    queryFn: ({ signal }) => fetchOverview(sessionId, signal),
  });

/** The averages of one session, or with null the best of any session. */
export const timesQuery = (sessionId: string | null) =>
  queryOptions({
    queryKey: [...STATISTICS_KEY, 'times', sessionId],
    queryFn: ({ signal }) => fetchTimes(sessionId, signal),
  });

/** Counts a new solve at once, then loads the statistics again. */
function addToStatistics(queryClient: QueryClient, solve: Solve): void {
  const time = resultMs(solve);
  queryClient.setQueryData(overviewQuery(solve.session_id).queryKey, (overview) => {
    if (!overview) return undefined;
    const solve_count = overview.solve_count + 1;
    if (time === null) return { ...overview, solve_count, dnf_count: overview.dnf_count + 1 };
    const total_ms = overview.total_ms + time;
    const mean_ms = calculateMean({ sum: total_ms, timed: solve_count - overview.dnf_count });
    return { ...overview, solve_count, total_ms, mean_ms };
  });
  void queryClient.invalidateQueries({ queryKey: STATISTICS_KEY });
}

/**
 * Drops the statistics after a solve was changed or deleted: a best that it was
 * part of is wrong from then on. Those on the screen are loaded again.
 */
function resetStatistics(queryClient: QueryClient): void {
  void queryClient.resetQueries({ queryKey: STATISTICS_KEY });
}

/**
 * Shows a solve the API just answered with at once, then loads the lists that
 * contain it again.
 */
export function showSavedSolve(queryClient: QueryClient, solve: Solve): void {
  const { queryKey } = recentSolvesQuery(solve.session_id);
  const recent = queryClient.getQueryData(queryKey);
  // An earlier attempt may have stored it without its answer reaching us. Then
  // it already counts. Of a solve older than the loaded ones that is not known.
  const mayBeStored = recent?.items.some(
    ({ id }, index) =>
      id === solve.id ||
      (index === recent.items.length - 1 &&
        recent.items.length < recent.pagination.total &&
        byNewest(solve, recent.items[index]!) > 0),
  );
  if (mayBeStored) resetStatistics(queryClient);
  else addToStatistics(queryClient, solve);
  queryClient.setQueryData<Page<Solve>>(
    queryKey,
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
  for (const { queryKey } of [recentSolvesQuery(session_id), latestSolvesQuery()]) {
    queryClient.setQueryData<Page<Solve>>(queryKey, (page) => page && changePage(page));
  }
  resetStatistics(queryClient);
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
  queryClient.removeQueries({ queryKey: latestSolvesQuery().queryKey });
  queryClient.removeQueries({ queryKey: solvesTodayQuery().queryKey });
  resetStatistics(queryClient);
}
