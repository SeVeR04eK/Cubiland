import type { CubeState } from './cubeState';

/** The nine stickers on the black body of a face that is 100 wide. */
export const FACE_ON_BODY = { corner: 14, inset: 5, step: 31.67, sticker: 26.67, radius: 5.34 };

export const BODY_COLOR = '#0b0c0e';

/** A face is 100 wide. Next to each other, the faces leave a narrow gap. */
const STEP = 105;
const PLACES: Record<keyof CubeState, readonly [column: number, row: number]> = {
  U: [1, 0],
  L: [0, 1],
  F: [1, 1],
  R: [2, 1],
  B: [3, 1],
  D: [1, 2],
};

export const NET_WIDTH = 3 * STEP + 100;
export const NET_HEIGHT = 2 * STEP + 100;

/** Where each face of an unfolded cube begins. */
export const NET_FACES = (Object.keys(PLACES) as (keyof CubeState)[]).map((face) => ({
  face,
  x: PLACES[face][0] * STEP,
  y: PLACES[face][1] * STEP,
}));
