import {
  type InfiniteData,
  infiniteQueryOptions,
  type QueryClient,
  queryOptions,
  skipToken,
} from '@tanstack/react-query';

import { USUAL_PUZZLE } from '@/shared/lib/puzzles';

import { byNewest } from '../lib/averages';
import { localDay } from '../lib/localDay';
import type { SolveSource } from '../lib/solveSource';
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
    queryFn: ({ signal }) => fetchSolves({ source: sessionId, limit: RECENT_SOLVES }, signal),
  });

const HISTORY_KEY = ['solves', 'history'];

/**
 * The solves of a session or a cube, loaded part by part in both directions. It begins after as many of the newest as start says.
 */
export const historyQuery = (source: SolveSource, start = 0) =>
  infiniteQueryOptions({
    queryKey: [...HISTORY_KEY, source, start],
    queryFn: ({ pageParam, signal }) => fetchSolves({ source, ...pageParam }, signal),
    initialPageParam: { offset: start, limit: HISTORY_PAGE },
    getNextPageParam: ({ items, pagination }, pages, _, [first]) => {
      // Counted, because the solves after a deleted one move up.
      const end = pages.reduce((count, page) => count + page.items.length, first?.offset ?? 0);
      return items.length > 0 && end < pagination.total
        ? { offset: end, limit: HISTORY_PAGE }
        : undefined;
    },
    getPreviousPageParam: (_, __, { offset }) => {
      if (offset === 0) return undefined;
      const before = Math.max(0, offset - HISTORY_PAGE);
      return { offset: before, limit: offset - before };
    },
  });

/**
 * How many newer solves there are in a session, or with a cube. The answer is
 * null for a solve that cannot be loaded, which has no place among the others.
 */
export const newerSolvesQuery = (solveId: string, source: SolveSource) =>
  queryOptions({
    // Not among the solves, and asked for only once: the history begins at it,
    // and must not begin elsewhere while the user looks at it.
    queryKey: ['newer-solves', solveId, source],
    queryFn: async ({ client, signal }) => {
      const solve = await client.ensureQueryData(solveQuery(solveId)).catch(() => null);
      if (!solve) return null;
      const period = { from: solve.solved_at };
      const page = await fetchSolves({ source, limit: 1, period }, signal);
      return Math.max(0, page.pagination.total - 1);
    },
    staleTime: Infinity,
    gcTime: 0,
  });

/** What the overview shows, which is one average of 12. */
export const LATEST_SOLVES = 12;

/** The newest solves of the session that was used last, because an average never mixes sessions. */
export const latestSolvesQuery = () =>
  queryOptions({
    queryKey: ['solves', 'latest'],
    queryFn: ({ signal }) => fetchLatestSolves(signal),
  });

async function fetchLatestSolves(signal: AbortSignal): Promise<Page<Solve>> {
  const latest = await fetchSolves({ source: null, limit: LATEST_SOLVES }, signal);
  const sessionId = latest.items[0]?.session_id;
  if (sessionId === undefined || latest.items.every((solve) => solve.session_id === sessionId)) {
    return latest;
  }
  const ofSession = await fetchSolves({ source: sessionId, limit: LATEST_SOLVES }, signal);
  // Its only solve may have been deleted on another device in the meantime.
  return ofSession.items.length > 0 ? ofSession : fetchLatestSolves(signal);
}

/** How many solves the user has saved today, with any cube. */
export const solvesTodayQuery = () =>
  queryOptions({
    queryKey: ['solves', 'today'],
    queryFn: async ({ signal }) => {
      // Asked for here and not in the key, so that loading it again after
      // midnight counts the new day.
      const period = localDay();
      const page = await fetchSolves({ source: null, limit: 1, period }, signal);
      return page.pagination.total;
    },
  });

/** Which one it is in its session, counted from the first. */
export const solveNumberQuery = (
  solve: Pick<Solve, 'id' | 'session_id' | 'solved_at'> | undefined,
) =>
  queryOptions({
    queryKey: ['solves', 'number', solve?.id],
    queryFn: solve
      ? async ({ signal }) => {
          const period = { to: solve.solved_at };
          const page = await fetchSolves({ source: solve.session_id, limit: 1, period }, signal);
          return page.pagination.total;
        }
      : skipToken,
  });

export const solveQuery = (solveId: string) =>
  queryOptions({
    queryKey: ['solves', 'detail', solveId],
    queryFn: ({ signal }) => fetchSolve(solveId, signal),
  });

/** Everything that is calculated from saved solves. */
const STATISTICS_KEY = ['statistics'];

/** Personal best and mean of a session or a cube. */
export const overviewQuery = (source: SolveSource) =>
  queryOptions({
    queryKey: [...STATISTICS_KEY, 'overview', source],
    queryFn: ({ signal }) => fetchOverview(source, signal),
  });

/** The averages of a session, or the best of any session with a cube. */
export const timesQuery = (source: SolveSource) =>
  queryOptions({
    queryKey: [...STATISTICS_KEY, 'times', source],
    queryFn: ({ signal }) => fetchTimes(source, signal),
  });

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
  else void queryClient.invalidateQueries({ queryKey: STATISTICS_KEY });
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

/** Loads everything about solves again, when it is not known what the API has stored. */
export function reloadSolves(queryClient: QueryClient): void {
  resetStatistics(queryClient);
  void queryClient.invalidateQueries({ queryKey: ['solves'] });
  void queryClient.invalidateQueries({ queryKey: ['solve-sessions'] });
}

/** What the lists need to find a solve. */
type ListedSolve = Pick<Solve, 'id' | 'session_id'>;

/** Changes every loaded page that belongs to a list with this solve, and loads the lists again. */
function changeLists(
  queryClient: QueryClient,
  { session_id }: ListedSolve,
  changePage: (page: Page<Solve>) => Page<Solve>,
): void {
  for (const { queryKey } of [recentSolvesQuery(session_id), latestSolvesQuery()]) {
    queryClient.setQueryData<Page<Solve>>(queryKey, (page) => page && changePage(page));
  }
  resetStatistics(queryClient);
  const sessions = queryClient.getQueryData(sessionsQuery().queryKey);
  const puzzle = sessions?.find(({ id }) => id === session_id)?.puzzle;
  // Without the sessions no list of a cube can be open.
  for (const source of [session_id, puzzle ?? USUAL_PUZZLE]) {
    queryClient.setQueriesData<InfiniteData<Page<Solve>>>(
      { queryKey: [...HISTORY_KEY, source] },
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
export function forgetSolve(queryClient: QueryClient, solve: ListedSolve): void {
  queryClient.removeQueries({ queryKey: solveQuery(solve.id).queryKey });
  changeLists(queryClient, solve, ({ items, pagination }) => ({
    items: items.filter((item) => item.id !== solve.id),
    pagination: { ...pagination, total: pagination.total - 1 },
  }));
  void queryClient.invalidateQueries({ queryKey: ['solve-sessions'] });
}

/** Loads everything about the solves again, after many of them were added at once. */
export function forgetSolves(queryClient: QueryClient): void {
  void queryClient.resetQueries({ queryKey: HISTORY_KEY });
  resetStatistics(queryClient);
  void queryClient.invalidateQueries({ queryKey: ['solves'] });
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
