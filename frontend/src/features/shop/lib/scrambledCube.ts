import type { CubeState } from '@/shared/lib/cubeState';

/** The scrambled cube of the design, on which all sticker sets are compared. */
export const SCRAMBLED_CUBE: CubeState = {
  U: 'BBOBWRGWB',
  F: 'RGYBGORWO',
  R: 'OWGGRWGYG',
  // The sides that a picture does not show.
  L: '',
  B: '',
  D: '',
};
