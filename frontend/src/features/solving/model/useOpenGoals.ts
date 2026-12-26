import { useQuery } from '@tanstack/react-query';

import { goalsQuery } from '../api/goalsApi';
import { solvesTodayQuery, timesQuery } from '../api/queries';
import { distanceTo } from '../lib/goals';

/**
 * The goals that the user has not reached yet, and the solves of today. It asks only
 * for the numbers that the goals are about, and without them there is nothing to say:
 * the timer does not need them to work.
 */
export function useOpenGoals() {
  const goals = useQuery(goalsQuery()).data ?? [];
  const isDaily = goals.some(({ kind }) => kind === 'SOLVES_A_DAY');
  const isTimed = goals.some(({ kind }) => kind !== 'SOLVES_A_DAY');
  const times = useQuery({ ...timesQuery(null), enabled: isTimed }).data;
  const solvesToday = useQuery({ ...solvesTodayQuery(), enabled: isDaily }).data;

  return {
    goals: goals.filter((goal) => distanceTo(goal, { times, solvesToday }) !== 0),
    times,
    solvesToday,
  };
}
