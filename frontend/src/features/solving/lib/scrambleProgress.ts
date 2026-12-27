import {
  type CubeState,
  cubeStateFromMoves,
  FACES,
  invertMoves,
  splitMoves,
} from '@/shared/lib/cubeState';

/** How far a connected cube is with the scramble on the screen. */
export interface ScrambleProgress {
  /** How many moves of the scramble are done. */
  done: number;
  isScrambled: boolean;
  /**
   * The turns that lead back to the scramble; empty while the cube follows it. null if
   * nobody knows them, because the cube was not solved when the scramble began.
   */
  wayBack: string[] | null;
}

/** With more turns than these, solving the cube is easier than finding back. */
const LONGEST_WAY_BACK = 8;

const lookOf = (cube: CubeState) => FACES.map((face) => cube[face]).join('');

/** What the cube looks like after each move, and in the middle of each half turn. */
interface Positions {
  after: string[];
  /** Keyed by the look, with the number of moves before it. */
  halfway: Map<string, number>;
}

function positionsOf(scramble: readonly string[]): Positions {
  let cube = cubeStateFromMoves('');
  const after = [lookOf(cube)];
  const halfway = new Map<string, number>();
  scramble.forEach((move, index) => {
    if (move.endsWith('2')) {
      const quarter = move.slice(0, -1);
      // A half turn can be made in both directions.
      for (const half of [quarter, `${quarter}'`]) {
        halfway.set(lookOf(cubeStateFromMoves(half, cube)), index);
      }
    }
    cube = cubeStateFromMoves(move, cube);
    after.push(lookOf(cube));
  });
  return { after, halfway };
}

/** Follows a cube through a scramble. Every answer builds on the one before. */
export function followScramble(scramble: string) {
  const moves = splitMoves(scramble);
  const { after, halfway } = positionsOf(moves);

  return function progress(
    cube: CubeState,
    before?: ScrambleProgress,
    move?: string,
  ): ScrambleProgress {
    const look = lookOf(cube);
    // The last one, because a scramble could come through the same position twice.
    const done = after.lastIndexOf(look);
    if (done >= 0) return { done, isScrambled: done === moves.length, wayBack: [] };
    const half = halfway.get(look);
    if (half !== undefined) return { done: half, isScrambled: false, wayBack: [] };

    const lost = { done: 0, isScrambled: false, wayBack: null };
    if (!before?.wayBack || !move) return lost;
    const wayBack = joinTurns([invertMoves(move), ...before.wayBack]);
    if (wayBack.length > LONGEST_WAY_BACK) return lost;
    return { done: before.done, isScrambled: false, wayBack };
  };
}

const QUARTERS: Record<string, number> = { '': 1, '2': 2, "'": 3 };
const SUFFIXES = ['', '', '2', "'"];

/** Writes turns of the same face that follow each other as one, such as R R as R2. */
export function joinTurns(turns: readonly string[]): string[] {
  const joined: string[] = [];
  for (const turn of turns) {
    const face = turn.charAt(0);
    const last = joined.at(-1);
    if (last?.charAt(0) !== face) {
      joined.push(turn);
      continue;
    }
    joined.pop();
    const quarters = (QUARTERS[last.slice(1)]! + QUARTERS[turn.slice(1)]!) % 4;
    if (quarters > 0) joined.push(face + SUFFIXES[quarters]!);
  }
  return joined;
}
