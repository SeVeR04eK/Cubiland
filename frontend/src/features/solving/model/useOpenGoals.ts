import { useQuery } from '@tanstack/react-query';

import { type Puzzle, USUAL_PUZZLE } from '@/shared/lib/puzzles';

import { goalsQuery } from '../api/goalsApi';
import { solvesTodayQuery, timesQuery } from '../api/queries';
import { distanceTo } from '../lib/goals';

/**
 * The goals that the user has not reached yet, and the solves of today. Those for a
 * time are about the 3×3×3, and with another cube nothing can be done for them. It asks only
 * for the numbers that the goals are about, and without them there is nothing to say:
 * the timer does not need them to work.
 */
export function useOpenGoals(puzzle: Puzzle) {
  const all = useQuery(goalsQuery()).data ?? [];
  const goals = all.filter(({ kind }) => kind === 'SOLVES_A_DAY' || puzzle === USUAL_PUZZLE);
  const isDaily = goals.some(({ kind }) => kind === 'SOLVES_A_DAY');
  const isTimed = goals.some(({ kind }) => kind !== 'SOLVES_A_DAY');
  const times = useQuery({ ...timesQuery(USUAL_PUZZLE), enabled: isTimed }).data;
  const solvesToday = useQuery({ ...solvesTodayQuery(), enabled: isDaily }).data;

  return {
    goals: goals.filter((goal) => distanceTo(goal, { times, solvesToday }) !== 0),
    times,
    solvesToday,
  };
}
