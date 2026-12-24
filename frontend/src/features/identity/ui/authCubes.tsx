import { type CubeState, cubeStateFromMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';
import { Cube, type CubePose } from '@/shared/ui';

const plain = 'X'.repeat(9);
const PLAIN_CUBE: CubeState = { U: plain, L: plain, F: plain, R: plain, B: plain, D: plain };

/** The top layer is on its way back: this turn solves the cube. */
export const LAST_TURN = "U'";
export const ONE_TURN_TO_GO: CubePose = {
  state: cubeStateFromMoves('U'),
  move: LAST_TURN,
  progress: 58 / 90,
};

/** One corner was twisted by hand, which no sequence of moves can bring back. */
const TWISTED_CORNER: CubeState = {
  ...SOLVED_CUBE,
  U: 'WWWWWWWWG',
  F: 'GGRGGGGGG',
  R: 'WRRRRRRRR',
};

/** The first two layers are done, with yellow on top. */
const TWO_LAYERS: CubeState = {
  ...PLAIN_CUBE,
  U: 'XXXXYXXXX',
  F: 'XXXGGGGGG',
  R: 'XXXOOOOOO',
};

/** The cubes of the pages for account access, in the order of the way back in. */
export const authCubes = {
  forgotten: <Cube shadow state={PLAIN_CUBE} />,
  notation: <Cube shadow state={SOLVED_CUBE} move="R" progress={1 / 3} />,
  oneTurn: <Cube shadow {...ONE_TURN_TO_GO} />,
  solved: <Cube shadow state={SOLVED_CUBE} />,
  twisted: <Cube shadow state={TWISTED_CORNER} />,
  twoLayers: <Cube shadow state={TWO_LAYERS} />,
};
