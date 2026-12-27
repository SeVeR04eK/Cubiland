import { t } from '@lingui/core/macro';
import { useQuery } from '@tanstack/react-query';

import { useAuthStore } from '@/features/identity';
import { useFailureMessage } from '@/shared/ui';

import { latestResultsQuery } from '../api/practiceApi';
import type { DrillName } from '../api/types';
import type { Outcome } from '../lib/drills';
import { useVisitorResults } from './visitorResults';

/**
 * How each drill went the last time. The answer is null for a drill that was
 * not done yet, and undefined while that is not known.
 */
export function useLastResults(): (drill: DrillName) => Outcome | null | undefined {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const ofVisitor = useVisitorResults((state) => state.results);
  const { data, isError, refetch } = useQuery({ ...latestResultsQuery(), enabled: signedIn });
  useFailureMessage(
    {
      title: t`Your last results did not load`,
      description: t`You can practise without them.`,
    },
    signedIn && isError,
    () => void refetch(),
  );

  return (name) => {
    if (!signedIn) return ofVisitor[name] ?? null;
    return data && (data.find(({ drill }) => drill === name) ?? null);
  };
}
