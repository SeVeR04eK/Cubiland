import { resultOf } from '@/features/solving';

import type { SolveOfAverage } from '../api/bestSolves';

export type LeftOut = 'fastest' | 'slowest';

/** Why solves of an average do not count: half of them are its fastest, half its slowest. */
export function leftOutOf(solves: readonly SolveOfAverage[]): Map<string, LeftOut> {
  const leftOut = solves
    .filter((solve) => solve.is_left_out)
    .toSorted((a, b) => (resultOf(a) < resultOf(b) ? -1 : 1));
  return new Map(
    leftOut.map(({ id }, index) => [id, index < leftOut.length / 2 ? 'fastest' : 'slowest']),
  );
}
