import { FACES, parseMove, splitMoves } from '@/shared/lib/cubeState';
import { type Puzzle, scrambledCube } from '@/shared/lib/puzzles';

/** One line of a reconstruction, such as "R U R' // first pair". */
export interface SolutionStep {
  moves: string[];
  /** What the user calls it; empty without a comment. */
  name: string;
}

export interface Solution {
  steps: SolutionStep[];
  /** How often a layer is turned. Turning the whole cube does not count. */
  turnCount: number;
}

/** Something in the text that is no move. */
export interface WrongMove {
  wrongMove: string;
  /** Counted from 1, with the empty lines. */
  line: number;
}

/**
 * Reads a solution as cubers write it down: a step in each line, with its name
 * behind two slashes. Brackets only show which moves belong together.
 */
export function readSolution(text: string): Solution | WrongMove {
  const steps: SolutionStep[] = [];
  let turnCount = 0;
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    const [written = '', ...comment] = line.split('//');
    const moves = splitMoves(written.replaceAll(/[()[\]]/g, ' ').replaceAll(/[′`´]/g, "'"));
    for (const move of moves) {
      try {
        // A turn of the whole cube moves all three layers.
        if (parseMove(move).layers.length < 3) turnCount += 1;
      } catch {
        return { wrongMove: move, line: index + 1 };
      }
    }
    const name = comment.join('//').trim();
    if (moves.length > 0 || name) steps.push({ moves, name });
  }
  return { steps, turnCount };
}

/** Whether every side has one colour after the solution, however the cube is held. */
export function solves(solution: Solution, scramble: string, puzzle: Puzzle): boolean {
  const moves = solution.steps.flatMap((step) => step.moves);
  const cube = scrambledCube([scramble, ...moves].join(' '), puzzle);
  return cube !== null && FACES.every((face) => new Set(cube[face]).size === 1);
}

/** Whether the solution leaves the cube scrambled. Of a scramble that cannot be read it is not known. */
export const isUnsolved = (solution: Solution, scramble: string, puzzle: Puzzle): boolean =>
  scrambledCube(scramble, puzzle) !== null && !solves(solution, scramble, puzzle);
