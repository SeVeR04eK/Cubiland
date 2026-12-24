import { useMutation, useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@/services/api';

import { forgetSessionSolves, sessionsQuery } from '../api/queries';
import { createSession, deleteSession, renameSession } from '../api/solvingApi';
import type { SolveSession } from '../api/types';
import { dropUnsavedSolves } from './unsavedSolves';

/** Shows each change of the sessions as soon as the API has it. */
export function useSessionChanges() {
  const queryClient = useQueryClient();

  /** The list is loaded again in the background. */
  function update(change: (sessions: SolveSession[]) => SolveSession[]) {
    queryClient.setQueryData(sessionsQuery().queryKey, (current) => current && change(current));
    void queryClient.invalidateQueries({ queryKey: sessionsQuery().queryKey });
  }

  const create = useMutation({
    mutationFn: createSession,
    onSuccess: (session) => update((current) => [session, ...current]),
  });

  const rename = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => renameSession(id, name),
    onSuccess: ({ id, name }) =>
      update((current) => current.map((item) => (item.id === id ? { ...item, name } : item))),
  });

  const remove = useMutation({
    mutationFn: async (session: SolveSession) => {
      try {
        await deleteSession(session.id);
      } catch (error) {
        // Already deleted, for example in another tab.
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
    },
    onSuccess: (_, session) => {
      dropUnsavedSolves(session.id);
      forgetSessionSolves(queryClient, session.id);
      update((current) => current.filter((item) => item.id !== session.id));
    },
  });

  return { create, rename, remove };
}
