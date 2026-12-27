import { language, withinSentence } from '@/shared/i18n';
import { type CubeState, cubeStateFromMoves, solvedCube } from './cubeState';

/** The cubes that a session can be for, as the API names them. */
export type Puzzle = 'CUBE_2' | 'CUBE_3' | 'CUBE_4';

/** How many layers each has. */
const LAYERS: Record<Puzzle, number> = { CUBE_2: 2, CUBE_3: 3, CUBE_4: 4 };

/** From the smallest one. */
export const PUZZLES = Object.keys(LAYERS) as Puzzle[];

/** What lessons, algorithms and competitions are about, and what a new user has. */
export const USUAL_PUZZLE: Puzzle = 'CUBE_3';

export const isPuzzle = (value: string | null): value is Puzzle =>
  PUZZLES.some((puzzle) => puzzle === value);

/** Such as "4×4×4". */
export function puzzleName(puzzle: Puzzle): string {
  return Array<number>(3).fill(LAYERS[puzzle]).join('×');
}

/** As it stands in an address, such as "4x4x4". */
export const puzzleInAddress = (puzzle: Puzzle) => puzzleName(puzzle).replaceAll('×', 'x');

/** Names the cube in a title, such as "4×4×4 personal best", unless it is the usual one. */
export function titleFor(puzzle: Puzzle, title: string): string {
  if (puzzle === USUAL_PUZZLE) return title;
  const cube = puzzleName(puzzle);
  return language === 'en' ? `${cube} ${withinSentence(title)}` : `${cube}: ${title}`;
}

export const solvedPuzzle = (puzzle: Puzzle): CubeState => solvedCube(LAYERS[puzzle]);

/**
 * The cube after its scramble. It is null for one that cannot be read: other timers
 * also write scrambles as sentences, or for a cube that is not here.
 */
export function scrambledCube(scramble: string, puzzle: Puzzle): CubeState | null {
  try {
    return cubeStateFromMoves(scramble, solvedPuzzle(puzzle));
  } catch {
    return null;
  }
}
