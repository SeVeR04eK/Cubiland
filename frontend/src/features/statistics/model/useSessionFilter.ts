import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';

import { sessionsQuery } from '@/features/solving';

/** Keeps the chosen session in the address of another page of the statistics. */
export const sessionSearch = (id: string | null) =>
  id === null ? '' : `?${new URLSearchParams({ session: id })}`;

/** The session that the statistics are about, from the address: ?session=<id>. */
export function useSessionFilter() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sessions = useQuery(sessionsQuery());
  const wanted = searchParams.get('session');
  const session = sessions.data?.find(({ id }) => id === wanted);
  // An address can name a session that is deleted by now.
  const sessionId = sessions.data && !session ? null : wanted;

  return {
    sessions: sessions.data,
    isPending: sessions.isPending,
    session,
    /** null for all sessions. */
    sessionId,
    search: sessionSearch(sessionId),
    select: (id: string | null) =>
      setSearchParams(id === null ? {} : { session: id }, {
        replace: true,
        preventScrollReset: true,
      }),
  };
}
