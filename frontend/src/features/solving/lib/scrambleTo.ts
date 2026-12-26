import { inTime } from './inTime';

interface Pieces {
  /** Which piece is in each place. */
  pieces: number[];
  /** How often each is turned from how it would be solved there. */
  orientation: number[];
}

/** A scrambled 3×3×3. The places are numbered as in cubing.js. */
export interface CubeToScramble {
  corners: Pieces;
  edges: Pieces;
}

/** The moves that scramble a solved cube to this state, always the same ones. */
export const scrambleTo = (cube: CubeToScramble) => inTime(findScramble(cube));

async function findScramble({ corners, edges }: CubeToScramble): Promise<string> {
  const [{ KPattern }, { cube3x3x3 }, { experimentalSolve3x3x3IgnoringCenters }] =
    await Promise.all([
      import('cubing/kpuzzle'),
      import('cubing/puzzles'),
      import('cubing/search'),
    ]);
  const kpuzzle = await cube3x3x3.kpuzzle();
  const { CENTERS } = kpuzzle.defaultPattern().patternData;
  const state = new KPattern(kpuzzle, { CORNERS: corners, EDGES: edges, CENTERS: CENTERS! });
  const solution = await experimentalSolve3x3x3IgnoringCenters(state);
  // Backwards, a half turn is written as "F2'".
  return solution.invert().toString().replaceAll("2'", '2');
}
