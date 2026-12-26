import { useQuery } from '@tanstack/react-query';

import { type Algorithm, slowestCasesQuery } from '@/features/algorithms';
import { useAuthStore } from '@/features/identity';

import { caseOf } from '../lib/questions';

/** With fewer cases, the same moves would come again too soon (BR-PRC-002). */
export const MIN_SLOW_CASES = 3;

export interface SlowCase {
  algorithm: Algorithm;
  /** The mean time of the newest attempts. */
  usualMs: number;
}

/** The cases that take the user longest, slowest first. A visitor has none, as no times are kept. */
export function useSlowestCases({ enabled = true } = {}) {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const { data, isFetching, isError, refetch } = useQuery({
    ...slowestCasesQuery(),
    enabled: enabled && signedIn,
  });
  // A case that a later version does not have any more is left out.
  const cases: SlowCase[] | undefined = data?.flatMap(({ case_id, average_ms }) => {
    const algorithm = caseOf(case_id);
    return algorithm ? [{ algorithm, usualMs: average_ms }] : [];
  });
  return {
    signedIn,
    /** Undefined until they have loaded. */
    cases: signedIn ? cases : undefined,
    isFetching,
    hasFailed: signedIn && isError && !data,
    retry: () => void refetch(),
  };
}
