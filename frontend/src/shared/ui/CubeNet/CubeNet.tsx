import type { CubeState } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';

import { StickerFaceShapes } from '../StickerFace/StickerFace';
import { STICKER_COLORS } from '../stickerColors';
import styles from './CubeNet.module.css';

export interface CubeNetProps {
  /** Every sticker has a colour, as after a scramble. */
  state: CubeState;
  className?: string;
}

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
const FACES = Object.entries(PLACES) as [keyof CubeState, readonly [number, number]][];

/**
 * All six sides of a cube, unfolded around the front, to compare with a cube in
 * the hand. It has the width that its style gives it. Assistive technology does
 * not see it, so show the scramble as text beside it.
 */
export function CubeNet({ state, className }: CubeNetProps) {
  return (
    <svg
      viewBox={`0 0 ${3 * STEP + 100} ${2 * STEP + 100}`}
      aria-hidden="true"
      className={cx(styles.net, className)}
    >
      {FACES.map(([face, [column, row]]) => (
        <g key={face} transform={`translate(${column * STEP} ${row * STEP})`}>
          <StickerFaceShapes
            body
            colors={[...state[face]].map((color) => STICKER_COLORS[color as 'W'])}
          />
        </g>
      ))}
    </svg>
  );
}
