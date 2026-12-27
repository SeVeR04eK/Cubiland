import { t } from '@lingui/core/macro';
import { useQuery } from '@tanstack/react-query';

import { useAuthStore } from '@/features/identity';
import { useFailureMessage } from '@/shared/ui';

import { bestTimesQuery } from '../api/queries';

/** The best time of a case in milliseconds, for a user who is signed in and has tried it. */
export function useBestTimes(): (caseId: string) => number | undefined {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const { data, isError, refetch } = useQuery({ ...bestTimesQuery(), enabled: signedIn });
  useFailureMessage(
    {
      title: t`Your best times did not load`,
      description: t`The algorithms are all here.`,
    },
    signedIn && isError,
    () => void refetch(),
  );

  return (caseId) =>
    signedIn ? data?.find(({ case_id }) => case_id === caseId)?.best_ms : undefined;
}
