import {
  isPuzzle,
  type Puzzle,
  puzzleInAddress,
  PUZZLES,
  USUAL_PUZZLE,
} from '@/shared/lib/puzzles';

/**
 * Whose solves something is about: those of one session, given by its id, or with a
 * `Puzzle` those of all sessions with this cube. Times of different cubes are never
 * put together.
 */
export type SolveSource = string;

/** How a request names it. */
export const sourceQuery = (source: SolveSource): Record<string, string> =>
  isPuzzle(source) ? { puzzle: source } : { session_id: source };

/** How the pages of the statistics name it in their address. The usual cube needs no name. */
export function sourceSearch(source: SolveSource): string {
  if (source === USUAL_PUZZLE) return '';
  return `?${new URLSearchParams(isPuzzle(source) ? { cube: puzzleInAddress(source) } : { session: source })}`;
}

/** The cubes that the user has sessions for, from the smallest one. */
export const puzzlesOf = (sessions: readonly { puzzle: Puzzle }[]): Puzzle[] =>
  PUZZLES.filter((puzzle) => sessions.some((session) => session.puzzle === puzzle));
