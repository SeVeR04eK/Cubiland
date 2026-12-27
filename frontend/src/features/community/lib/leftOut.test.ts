import { expect, it } from 'vitest';

import type { CompetitionSolve } from '../api/competitionApi';
import { leftOut } from './leftOut';

const solve = (duration_ms: number, penalty: CompetitionSolve['penalty'] = 'NONE') => ({
  duration_ms,
  penalty,
});

it.each([
  [
    [solve(12), solve(10), solve(14), solve(13), solve(11)],
    [1, 2],
  ],
  // With the penalty it is the slowest one.
  [
    [solve(1_000, 'PLUS_TWO'), solve(2_000), solve(1_500), solve(1_600), solve(1_700)],
    [2, 0],
  ],
  [
    [solve(9, 'DNF'), solve(12), solve(13), solve(14), solve(15)],
    [1, 0],
  ],
  // Two different ones, also when all are the same.
  [
    [solve(10), solve(10), solve(10), solve(10), solve(10)],
    [0, 4],
  ],
])('finds the best and the worst solve', (solves, places) => {
  expect(leftOut(solves)).toEqual(places);
});
