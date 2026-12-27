import { t } from '@lingui/core/macro';
import { type QueryKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuthStore } from '@/features/identity';
import { toast, useFailureMessage } from '@/shared/ui';

import type { Algorithm } from '../lib/algorithms';
import { titleOf } from '../lib/describe';

interface CaseEntriesOptions<Entry> {
  /** Loads all entries of the user. */
  query: { queryKey: QueryKey; queryFn?: unknown };
  save: (caseId: string, entry: Entry | undefined) => Promise<void>;
  loadFailure: { title: string; description: string };
  /** Says that a change of this case did not work. */
  saveFailure: (title: string) => string;
}

/**
 * What a user who is signed in has set for the cases, with one entry for a case
 * at most. A change shows at once and is saved in the background.
 */
export function useCaseEntries<Entry extends { case_id: string }>({
  query,
  save,
  loadFailure,
  saveFailure,
}: CaseEntriesOptions<Entry>) {
  const queryClient = useQueryClient();
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const { queryKey } = query;
  const { data, isPending, isError, refetch } = useQuery<Entry[]>({
    ...(query as { queryKey: QueryKey }),
    enabled: signedIn,
  });
  useFailureMessage(loadFailure, signedIn && isError, () => void refetch());

  const mutationKey = [...queryKey, 'save'];
  /** Otherwise there are newer choices on the screen, which are still on their way. */
  const isLast = () => queryClient.isMutating({ mutationKey }) === 1;

  function show(caseId: string, entry: Entry | undefined) {
    queryClient.setQueryData<Entry[]>(queryKey, (entries = []) => {
      const others = entries.filter(({ case_id }) => case_id !== caseId);
      return entry ? [...others, entry] : others;
    });
  }

  const { mutate } = useMutation({
    mutationKey,
    mutationFn: ({ algorithm, entry }: { algorithm: Algorithm; entry: Entry | undefined }) =>
      save(algorithm.id, entry),
    // One after the other, so that the last choice is the one that stays.
    scope: { id: mutationKey.join('-') },
    networkMode: 'always',
    onMutate: async ({ algorithm, entry }) => {
      await queryClient.cancelQueries({ queryKey });
      const before = queryClient.getQueryData<Entry[]>(queryKey);
      show(algorithm.id, entry);
      return before?.find(({ case_id }) => case_id === algorithm.id);
    },
    onError: (_error, { algorithm }, before) => {
      if (isLast()) show(algorithm.id, before);
      toast.error(saveFailure(titleOf(algorithm)), {
        description: t`Check your connection, then try again.`,
      });
    },
    onSettled: () => {
      if (isLast()) void queryClient.invalidateQueries({ queryKey });
    },
  });

  return {
    signedIn,
    /** Undefined until they have loaded. */
    entries: signedIn ? data : undefined,
    isLoading: signedIn && isPending,
    set: (algorithm: Algorithm, entry: Entry | undefined) => mutate({ algorithm, entry }),
  };
}
