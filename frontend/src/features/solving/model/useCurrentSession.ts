import { useQuery } from '@tanstack/react-query';

import { sessionsQuery } from '../api/queries';
import { useSelectedSession } from './selectedSession';

/**
 * The session new solves go into: the one the user chose, or the newest, which
 * is the best guess without a choice.
 */
export function useCurrentSession(userId: string | undefined) {
  const sessions = useQuery(sessionsQuery());
  const chosen = useSelectedSession((state) => (state.userId === userId ? state.sessionId : null));
  const session = sessions.data?.find(({ id }) => id === chosen) ?? sessions.data?.[0];
  // While the sessions are unknown, the chosen one still counts.
  const sessionId = sessions.data ? (session?.id ?? null) : chosen;
  return { sessions, session, sessionId };
}
