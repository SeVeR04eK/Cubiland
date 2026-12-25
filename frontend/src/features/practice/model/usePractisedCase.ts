import { useSearchParams } from 'react-router';

import { type Algorithm, ALGORITHMS } from '@/features/algorithms';

import { drillPath } from '../lib/drills';

const algorithmOf = (id: string | null | undefined) => ALGORITHMS.find((item) => item.id === id);

/** Short, common, and the one that the drill shows in the list. */
const FIRST_CASE = 'pll-t';

/** Where "One algorithm" is chosen or done with a certain case. */
export function algorithmPath(slug: string, algorithm: Algorithm, part?: 'run'): string {
  return `${drillPath(slug, part)}?case=${algorithm.id}`;
}

/** The case in the address, otherwise the one of the last time if there was one. */
export function usePractisedCase(lastCaseId?: string | null): Algorithm {
  const [params] = useSearchParams();
  return algorithmOf(params.get('case')) ?? algorithmOf(lastCaseId) ?? algorithmOf(FIRST_CASE)!;
}
