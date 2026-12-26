import { ApiError, apiRequest } from '@/services/api';

import type {
  ImportedSolve,
  Page,
  Solve,
  SolveNotes,
  SolveSession,
  StatisticsOverview,
  StatisticsTimes,
  TimedSolve,
} from './types';

/** The API's largest page, and that of the solves. */
const MAX_PAGE = 100;
export const MAX_SOLVES = 1_000;

const WAIT_MS = 15_000;
const MAX_WAITS = 5;

/**
 * Repeats a request that came too soon. The API takes a hundred of a kind in a
 * minute, and only a history of more than 100,000 solves needs so many.
 */
async function patiently<T>(request: () => Promise<T>): Promise<T> {
  for (let waits = 0; ; waits += 1) {
    try {
      return await request();
    } catch (error) {
      const isTooSoon = error instanceof ApiError && error.status === 429;
      if (!isTooSoon || waits === MAX_WAITS) throw error;
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
    }
  }
}

/**
 * Saves a solve, also a deleted one that had notes. Sending it again returns the
 * stored solve, unchanged.
 */
export function createSolve(solve: TimedSolve & Partial<SolveNotes>): Promise<Solve> {
  const { id, session_id, duration_ms, step_ends_ms, penalty, scramble, solved_at } = solve;
  const { note, reconstruction } = solve;
  return apiRequest<Solve>('/solves', {
    method: 'POST',
    body: {
      id,
      session_id,
      duration_ms,
      step_ends_ms,
      penalty,
      scramble,
      note,
      reconstruction,
      solved_at,
    },
  });
}

/** Changes only what is given. */
export function updateSolve(
  solveId: string,
  changes: Partial<Pick<Solve, 'penalty' | keyof SolveNotes>>,
): Promise<Solve> {
  return apiRequest<Solve>(`/solves/${encodeURIComponent(solveId)}`, {
    method: 'PATCH',
    body: changes,
  });
}

export function fetchSolve(solveId: string, signal?: AbortSignal): Promise<Solve> {
  return apiRequest<Solve>(`/solves/${encodeURIComponent(solveId)}`, { signal });
}

export function deleteSolve(solveId: string): Promise<void> {
  return apiRequest<void>(`/solves/${encodeURIComponent(solveId)}`, { method: 'DELETE' });
}

interface SolvesQuery {
  sessionId: string | null;
  limit: number;
  offset?: number;
  /** The first and the last moment to include. */
  period?: { from?: string; to?: string };
}

/** Part of the user's solves, or of those in one session, newest first. */
export function fetchSolves(
  { sessionId, limit, offset = 0, period }: SolvesQuery,
  signal?: AbortSignal,
): Promise<Page<Solve>> {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset), ...period });
  if (sessionId !== null) query.set('session_id', sessionId);
  return apiRequest<Page<Solve>>(`/solves?${query}`, { signal });
}

/** Every solve of the user, or of one session, oldest first. */
export async function fetchAllSolves(
  sessionId: string | null,
  signal?: AbortSignal,
): Promise<Solve[]> {
  // By id, because an older solve that is added meanwhile moves the others down.
  const solves = new Map<string, Solve>();
  let total = 0;
  for (let offset = 0; ; offset += MAX_SOLVES) {
    const query = new URLSearchParams({
      limit: String(MAX_SOLVES),
      offset: String(offset),
      sort_order: 'asc',
    });
    if (sessionId !== null) query.set('session_id', sessionId);
    const { items, pagination } = await patiently(() =>
      apiRequest<Page<Solve>>(`/solves?${query}`, { signal }),
    );
    if (pagination.total < total) {
      // One that is deleted moves the others up, past the part that comes next.
      return fetchAllSolves(sessionId, signal);
    }
    total = pagination.total;
    for (const solve of items) solves.set(solve.id, solve);
    if (items.length < MAX_SOLVES) return [...solves.values()];
  }
}

/**
 * Adds solves from another timer to a session and returns how many of them were
 * new. The user already had the others, so the same ones can be sent again.
 */
export async function importSolves(sessionId: string, solves: ImportedSolve[]): Promise<number> {
  const { added } = await patiently(() =>
    apiRequest<{ added: number }>('/solves/import', {
      method: 'POST',
      body: { session_id: sessionId, solves },
    }),
  );
  return added;
}

/** Every session of the user, newest first. The API creates the first one. */
export async function fetchSessions(signal?: AbortSignal): Promise<SolveSession[]> {
  const sessions: SolveSession[] = [];
  for (;;) {
    const page = await apiRequest<Page<SolveSession>>(
      `/solve-sessions?limit=${MAX_PAGE}&offset=${sessions.length}`,
      { signal },
    );
    sessions.push(...page.items);
    if (page.items.length === 0 || sessions.length >= page.pagination.total) return sessions;
  }
}

export function createSession(name: string): Promise<SolveSession> {
  return apiRequest<SolveSession>('/solve-sessions', { method: 'POST', body: { name } });
}

/** Renames the session, or puts it into a folder. A folder of null means none. */
export function changeSession(
  sessionId: string,
  changes: Partial<Pick<SolveSession, 'name' | 'folder'>>,
): Promise<SolveSession> {
  return apiRequest<SolveSession>(`/solve-sessions/${encodeURIComponent(sessionId)}`, {
    method: 'PATCH',
    body: changes,
  });
}

/** Renames a folder, or with null takes its sessions out of it. */
export function moveFolder(folder: string, toFolder: string | null): Promise<void> {
  return apiRequest<void>('/solve-session-folders', {
    method: 'PATCH',
    body: { folder, to_folder: toFolder },
  });
}

/** Deletes the session with all its solves. */
export function deleteSession(sessionId: string): Promise<void> {
  return apiRequest<void>(`/solve-sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
}

const ofSession = (sessionId: string | null) =>
  sessionId === null ? '' : `?${new URLSearchParams({ session_id: sessionId })}`;

/** Personal best and mean of all solves, or of those in one session. */
export function fetchOverview(
  sessionId: string | null,
  signal?: AbortSignal,
): Promise<StatisticsOverview> {
  return apiRequest<StatisticsOverview>(`/statistics/overview${ofSession(sessionId)}`, { signal });
}

/** The single and every average, current and best. */
export function fetchTimes(
  sessionId: string | null,
  signal?: AbortSignal,
): Promise<StatisticsTimes> {
  return apiRequest<StatisticsTimes>(`/statistics/times${ofSession(sessionId)}`, { signal });
}
