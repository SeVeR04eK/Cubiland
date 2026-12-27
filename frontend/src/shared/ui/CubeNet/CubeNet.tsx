import { NET_FACES, NET_HEIGHT, NET_WIDTH } from '@/shared/lib/cubeNet';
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

/**
 * All six sides of a cube, unfolded around the front, to compare with a cube in
 * the hand. It has the width that its style gives it. Assistive technology does
 * not see it, so show the scramble as text beside it.
 */
export function CubeNet({ state, className }: CubeNetProps) {
  return (
    <svg
      viewBox={`0 0 ${NET_WIDTH} ${NET_HEIGHT}`}
      aria-hidden="true"
      className={cx(styles.net, className)}
    >
      {NET_FACES.map(({ face, x, y }) => (
        <g key={face} transform={`translate(${x} ${y})`}>
          <StickerFaceShapes
            body
            colors={[...state[face]].map((color) => STICKER_COLORS[color as 'W'])}
          />
        </g>
      ))}
    </svg>
  );
}
