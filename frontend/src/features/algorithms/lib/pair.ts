import type { Algorithm } from './algorithms';
import { cubeOf } from './lastLayer';

/** Where the corner and the edge of an F2L case are, with their slot at the front right. */
export interface Pair {
  /** The corner is in the slot, or above it. */
  isCornerInSlot: boolean;
  /** Where the white of the corner looks. */
  white: 'down' | 'up' | 'front' | 'right';
  /** The edge is in the slot, or on this side of the top. */
  edge: 'slot' | 'front' | 'right' | 'back' | 'left';
  /** Which colour of the edge looks up, or to the front if it is in the slot. */
  edgeColor: 'front' | 'right';
}

const EDGES = [
  { edge: 'front', top: 7, side: 'F' },
  { edge: 'right', top: 5, side: 'R' },
  { edge: 'back', top: 1, side: 'B' },
  { edge: 'left', top: 3, side: 'L' },
] as const;

export function pairOf(algorithm: Algorithm): Pair {
  const cube = cubeOf(algorithm);
  const colorOf = (sticker: string) => (sticker === cube.F[4] ? 'front' : 'right');

  // The pieces on top have no colour, except for these two.
  const isCornerInSlot = cube.U[8] === 'X';
  const [below, front, right] = isCornerInSlot
    ? [cube.D[2], cube.F[8], cube.R[6]]
    : [cube.U[8], cube.F[2], cube.R[0]];
  const white =
    front === 'W'
      ? 'front'
      : right === 'W'
        ? 'right'
        : below === 'W' && isCornerInSlot
          ? 'down'
          : 'up';

  const onTop = EDGES.find(({ top }) => cube.U[top] !== 'X');
  return {
    isCornerInSlot,
    white,
    edge: onTop?.edge ?? 'slot',
    edgeColor: colorOf(onTop ? cube.U[onTop.top]! : cube.F[5]!),
  };
}
