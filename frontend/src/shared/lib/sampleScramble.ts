import type { CubeState } from '@/shared/ui';

/**
 * The scramble that the design shows, and the cube it leads to from a solved
 * cube with white on top and green in front. Change them together.
 */
export const SAMPLE_SCRAMBLE = "L2 D' F' U L2 B' D R' U2 R2 F R2 B L2 B R2 B' D2 L2 F2";
export const SAMPLE_CUBE: CubeState = {
  U: 'BWYYWRBBB',
  L: 'RGRWOWBBO',
  F: 'YWOOGGWGY',
  R: 'WYRRRYOYW',
  B: 'GGWBBRROY',
  D: 'GOGRYOOBG',
};
