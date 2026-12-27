import { useQuery } from '@tanstack/react-query';

import { USUAL_PUZZLE } from '@/shared/lib/puzzles';

import { sessionsQuery } from '../api/queries';
import { useSelectedSession } from './selectedSession';

/**
 * The session new solves go into: the one the user chose, or the newest, which
 * is the best guess without a choice.
 */
export function useCurrentSession(userId: string | undefined) {
  const sessions = useQuery(sessionsQuery());
  const selected = useSelectedSession();
  const chosen = selected.userId === userId ? selected : null;
  const session = sessions.data?.find(({ id }) => id === chosen?.sessionId) ?? sessions.data?.[0];
  // While the sessions are unknown, the chosen one still counts.
  const sessionId = sessions.data ? (session?.id ?? null) : (chosen?.sessionId ?? null);
  const puzzle = session?.puzzle ?? chosen?.puzzle ?? USUAL_PUZZLE;
  return { sessions, session, sessionId, puzzle };
}
