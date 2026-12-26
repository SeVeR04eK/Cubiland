import { type CubeState, cubeStateFromMoves } from './cubeState';
import { FAMOUS_SOLVES, type FamousSolve } from './famousSolves';

const DAY_MS = 86_400_000;

/**
 * The scramble of a day, the same one for everybody: that of a famous solve. They
 * follow each other in the order of the list and begin anew after the last one.
 */
export function dailyScramble(day = new Date()): {
  moves: string;
  state: CubeState;
  solve: FamousSolve;
} {
  // The date as if it were one in UTC, where every day is equally long.
  const number = Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / DAY_MS;
  const solve = FAMOUS_SOLVES[number % FAMOUS_SOLVES.length] ?? FAMOUS_SOLVES[0];
  return { moves: solve.scramble, state: cubeStateFromMoves(solve.scramble), solve };
}
