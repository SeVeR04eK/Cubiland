import type { ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './Cube.module.css';
import { CUBE_BOX, SHADOW_PATH } from './geometry';

export interface CubeFrameProps {
  /** Draws the flat shadow on the mat; only large cubes have one. */
  shadow?: boolean;
  /** Width of a cube that is not turning. By default the parent decides. */
  width?: number;
  /**
   * What the picture shows. Leave it out if the text beside it says so; the
   * picture is then hidden from assistive technology.
   */
  label?: string;
  className?: string;
}

/**
 * The picture around the pieces of a cube. It has the size of a cube at rest; a
 * turning layer and the shadow reach beyond it, so that nothing around the cube
 * moves during a turn.
 */
export function CubeFrame({
  shadow = false,
  width,
  label,
  className,
  children,
}: CubeFrameProps & { children: ReactNode }) {
  return (
    <svg
      viewBox={`${CUBE_BOX.left} ${CUBE_BOX.top} ${CUBE_BOX.width} ${CUBE_BOX.height}`}
      width={width}
      height={width && (width * CUBE_BOX.height) / CUBE_BOX.width}
      className={cx(styles.cube, className)}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {shadow && <path d={SHADOW_PATH} className={styles.shadow} />}
      {children}
    </svg>
  );
}
