import { apiRequest } from '@/services/api';

import type { Page, Penalty, Solve, SolveSession, TimedSolve } from './types';

/** The API's largest page. */
const MAX_PAGE = 100;

/** Saves a solve. Sending it again returns the stored solve, unchanged. */
export function createSolve(solve: TimedSolve): Promise<Solve> {
  const { id, session_id, duration_ms, penalty, scramble, solved_at } = solve;
  return apiRequest<Solve>('/solves', {
    method: 'POST',
    body: { id, session_id, duration_ms, penalty, scramble, solved_at },
  });
}

export function updatePenalty(solveId: string, penalty: Penalty): Promise<Solve> {
  return apiRequest<Solve>(`/solves/${encodeURIComponent(solveId)}`, {
    method: 'PATCH',
    body: { penalty },
  });
}

/** The newest solves of a session, newest first. */
export function fetchRecentSolves(
  sessionId: string,
  limit: number,
  signal?: AbortSignal,
): Promise<Page<Solve>> {
  const query = new URLSearchParams({ session_id: sessionId, limit: String(limit) });
  return apiRequest<Page<Solve>>(`/solves?${query}`, { signal });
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

export function renameSession(sessionId: string, name: string): Promise<SolveSession> {
  return apiRequest<SolveSession>(`/solve-sessions/${encodeURIComponent(sessionId)}`, {
    method: 'PATCH',
    body: { name },
  });
}

/** Deletes the session with all its solves. */
export function deleteSession(sessionId: string): Promise<void> {
  return apiRequest<void>(`/solve-sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
}
