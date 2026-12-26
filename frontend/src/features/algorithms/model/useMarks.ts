import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuthStore } from '@/features/identity';
import { toast, useFailureMessage } from '@/shared/ui';

import { saveMark } from '../api/marksApi';
import { marksQuery } from '../api/queries';
import type { Mark } from '../api/types';
import type { Algorithm } from '../lib/algorithms';
import { titleOf } from '../lib/describe';

export interface CaseMarks {
  of: (caseId: string) => Mark | undefined;
  set: (algorithm: Algorithm, mark: Mark | undefined) => void;
}

const SAVING = ['algorithms', 'marks', 'save'];

/** What a user who is signed in says about the cases. Undefined until it has loaded. */
export function useMarks(): CaseMarks | undefined {
  const queryClient = useQueryClient();
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const { data, isError, refetch } = useQuery({ ...marksQuery(), enabled: signedIn });
  const { queryKey } = marksQuery();
  useFailureMessage(
    {
      title: 'What you have learned did not load',
      description: 'The algorithms are all here.',
    },
    signedIn && isError,
    () => void refetch(),
  );

  /** Otherwise there are newer choices on the screen, which are still on their way. */
  const isLast = () => queryClient.isMutating({ mutationKey: SAVING }) === 1;

  function show(caseId: string, mark: Mark | undefined) {
    queryClient.setQueryData(queryKey, (marks = []) => {
      const others = marks.filter(({ case_id }) => case_id !== caseId);
      return mark ? [...others, { case_id: caseId, mark }] : others;
    });
  }

  const { mutate } = useMutation({
    mutationKey: SAVING,
    mutationFn: ({ algorithm, mark }: { algorithm: Algorithm; mark: Mark | undefined }) =>
      saveMark(algorithm.id, mark),
    // One after the other, so that the last choice is the one that stays.
    scope: { id: 'algorithm-marks' },
    networkMode: 'always',
    onMutate: async ({ algorithm, mark }) => {
      await queryClient.cancelQueries({ queryKey });
      const before = queryClient.getQueryData(queryKey);
      show(algorithm.id, mark);
      return before?.find(({ case_id }) => case_id === algorithm.id)?.mark;
    },
    onError: (_error, { algorithm }, before) => {
      if (isLast()) show(algorithm.id, before);
      toast.error(`${titleOf(algorithm)} could not be marked`, {
        description: 'Check your connection, then try again.',
      });
    },
    onSettled: () => {
      if (isLast()) void queryClient.invalidateQueries({ queryKey });
    },
  });

  if (!signedIn || !data) return undefined;
  return {
    of: (caseId) => data.find(({ case_id }) => case_id === caseId)?.mark,
    set: (algorithm, mark) => mutate({ algorithm, mark }),
  };
}
