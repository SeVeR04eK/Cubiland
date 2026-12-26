import type { Challenge } from '../api/challengesApi';

interface Description {
  task: (target: number) => string;
  about: string;
  /** Where it is done. */
  to: string;
}

export const CHALLENGES: Record<Challenge['kind'], Description> = {
  SOLVES: {
    task: (target) => `Save ${target} solves`,
    about: 'In any session. Typed and imported times count too.',
    to: '/timer',
  },
  SOLVE_DAYS: {
    task: (target) => `Solve on ${target} days`,
    about: 'One solve a day is enough.',
    to: '/timer',
  },
  ALGORITHMS: {
    task: (target) => `Time ${target} algorithms`,
    about: 'One case can count several times.',
    to: '/algorithms',
  },
  CASES: {
    task: (target) => `Time ${target} different cases`,
    about: 'From PLL, OLL and F2L, as you like.',
    to: '/algorithms',
  },
  DRILLS: {
    task: (target) => `Finish ${target} drills`,
    about: 'Every drill counts, also the same one again.',
    to: '/practice',
  },
};
