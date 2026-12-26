import { useMutation, useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@/services/api';

import { forgetSessionSolves, sessionsQuery } from '../api/queries';
import { changeSession, createSession, deleteSession, moveFolder } from '../api/solvingApi';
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

  const change = useMutation({
    mutationFn: ({ id, ...changes }: { id: string; name?: string; folder?: string | null }) =>
      changeSession(id, changes),
    onSuccess: ({ id, name, folder }) =>
      update((current) =>
        current.map((item) => (item.id === id ? { ...item, name, folder } : item)),
      ),
  });

  /** Renames a folder, or with null removes it and keeps its sessions. */
  const changeFolder = useMutation({
    mutationFn: async ({ folder, toFolder }: { folder: string; toFolder: string | null }) => {
      try {
        await moveFolder(folder, toFolder);
      } catch (error) {
        // Already gone, for example in another tab.
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
    },
    onSuccess: (_, { folder, toFolder }) =>
      update((current) =>
        current.map((item) => (item.folder === folder ? { ...item, folder: toFolder } : item)),
      ),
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

  return { create, change, changeFolder, remove };
}
