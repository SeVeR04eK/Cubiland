import {
  type CubeState,
  cubeStateFromMoves,
  invertMoves,
  splitMoves,
} from '@/shared/lib/cubeState';
import type { PlayerMove } from '@/shared/ui';

import type { Algorithm, Way } from './algorithms';

/** The cube as it is held for the last layer. */
const YELLOW_ON_TOP: CubeState = {
  U: 'YYYYYYYYY',
  F: 'GGGGGGGGG',
  R: 'OOOOOOOOO',
  B: 'BBBBBBBBB',
  L: 'RRRRRRRRR',
  D: 'WWWWWWWWW',
};

/** The same without the colours of the pieces on top, which come later. */
const FIRST_TWO_LAYERS: CubeState = {
  ...YELLOW_ON_TOP,
  U: 'XXXXYXXXX',
  F: 'XXXGGGGGG',
  R: 'XXXOOOOOO',
  B: 'XXXBBBBBB',
  L: 'XXXRRRRRR',
};

/** What an algorithm leaves behind. */
const afterOf = ({ set }: Algorithm) => (set === 'F2L' ? FIRST_TWO_LAYERS : YELLOW_ON_TOP);

/** A piece that the moves bring from one place of the top to another, of 0 to 8. */
export interface Arrow {
  from: number;
  to: number;
  /** Two pieces that change places have one arrow with two heads. */
  isSwap: boolean;
}

/** The last layer from above, with green in front. */
export interface LastLayer {
  /** The nine stickers of the top, row by row. */
  top: string;
  /** The stickers beside the top, from left to right and from back to front. */
  back: string;
  front: string;
  left: string;
  right: string;
  /** Where the pieces go; empty while the top is not yellow yet. */
  arrows: Arrow[];
}

const reversed = (stickers: string) => [...stickers].reverse().join('');

/** The moves with the last turn of the top. */
export const allMoves = ({ moves, lastTurn = '' }: Way) => `${moves} ${lastTurn}`;

/** The cube before the moves of an algorithm, which leave it solved or as it is given. */
export function cubeOf(algorithm: Algorithm, after = afterOf(algorithm)): CubeState {
  return cubeStateFromMoves(invertMoves(allMoves(algorithm)), after);
}

/** A cube as it is drawn for a case. For OLL, only yellow matters. */
export function drawnCube({ set }: Algorithm, cube: CubeState): CubeState {
  if (set !== 'OLL') return cube;
  const faces = Object.entries(cube).map(([face, stickers]) => [
    face,
    stickers.replace(/[^Y]/g, 'X'),
  ]);
  return Object.fromEntries(faces) as CubeState;
}

/** The cube before the moves, as it is drawn. */
export const drawnCubeOf = (algorithm: Algorithm) => drawnCube(algorithm, cubeOf(algorithm));

/** Every move with the cube before it. The last turn of the top is one of them. */
export function movesOnCube(algorithm: Algorithm): PlayerMove[] {
  let state = cubeOf(algorithm);
  return splitMoves(allMoves(algorithm)).map((move) => {
    const step = { state, move };
    state = cubeStateFromMoves(move, state);
    return step;
  });
}

/** The last layer of a cube, with arrows for these moves once its top is yellow. */
export function lastLayerIn({ U, B, F, L, R }: CubeState, moves: string): LastLayer {
  // Where the edges of the top have their other sticker. Without a colour, it does not matter.
  const sides: Record<number, string | undefined> = { 1: B[1], 3: L[1], 5: R[1], 7: F[1] };
  const isYellow = !/[^Y]/.test(U);
  return {
    top: U,
    // These two are read from the other side of the cube.
    back: reversed(B.slice(0, 3)),
    right: reversed(R.slice(0, 3)),
    front: F.slice(0, 3),
    left: L.slice(0, 3),
    arrows: isYellow ? arrowsOf(moves).filter(({ from }) => sides[from] !== 'X') : [],
  };
}

/** The case that an algorithm solves. */
export function lastLayerOf(algorithm: Algorithm): LastLayer {
  return lastLayerIn(cubeOf(algorithm), allMoves(algorithm));
}

function arrowsOf(moves: string): Arrow[] {
  // Every place of the top gets a sticker of its own, to follow it.
  const { U } = cubeStateFromMoves(moves, { ...YELLOW_ON_TOP, U: '012345678' });
  const comesFrom = [...U].map(Number);
  return comesFrom.flatMap((from, to) => {
    const isSwap = comesFrom[from] === to;
    return from === to || (isSwap && from > to) ? [] : [{ from, to, isSwap }];
  });
}
