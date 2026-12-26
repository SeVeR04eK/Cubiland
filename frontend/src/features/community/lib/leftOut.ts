import { resultMs } from '@/features/solving';

import type { CompetitionSolve } from '../api/competitionApi';

/** The places of the best and the worst solve, which do not count for the average. */
export function leftOut(solves: readonly CompetitionSolve[]): [best: number, worst: number] {
  const results = solves.map((solve) => resultMs(solve) ?? Infinity);
  const best = results.indexOf(Math.min(...results));
  const worst = results.lastIndexOf(Math.max(...results));
  return [best, worst];
}
