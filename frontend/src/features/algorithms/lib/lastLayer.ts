import { type CubeState, cubeStateFromMoves, invertMoves } from '@/shared/lib/cubeState';

import type { Algorithm } from './algorithms';

/** The cube as it is held for the last layer. */
const YELLOW_ON_TOP: CubeState = {
  U: 'YYYYYYYYY',
  F: 'GGGGGGGGG',
  R: 'OOOOOOOOO',
  B: 'BBBBBBBBB',
  L: 'RRRRRRRRR',
  D: 'WWWWWWWWW',
};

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

const allMoves = ({ moves, lastTurn = '' }: Algorithm) => `${moves} ${lastTurn}`;

/** The cube before the moves of an algorithm. */
export function cubeOf(algorithm: Algorithm): CubeState {
  return cubeStateFromMoves(invertMoves(allMoves(algorithm)), YELLOW_ON_TOP);
}

/** The same without the colours that do not matter: until the top is yellow, only yellow does. */
export function drawnCubeOf(algorithm: Algorithm): CubeState {
  const cube = cubeOf(algorithm);
  if (algorithm.set === 'PLL') return cube;
  const faces = Object.entries(cube).map(([face, stickers]) => [
    face,
    stickers.replace(/[^Y]/g, 'X'),
  ]);
  return Object.fromEntries(faces) as CubeState;
}

/** The case that an algorithm solves. */
export function lastLayerOf(algorithm: Algorithm): LastLayer {
  const { U, B, F, L, R } = cubeOf(algorithm);
  return {
    top: U,
    // These two are read from the other side of the cube.
    back: reversed(B.slice(0, 3)),
    right: reversed(R.slice(0, 3)),
    front: F.slice(0, 3),
    left: L.slice(0, 3),
    arrows: algorithm.set === 'PLL' ? arrowsOf(allMoves(algorithm)) : [],
  };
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
