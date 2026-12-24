import type { CSSProperties, ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './Cube.module.css';
import { type Box, CUBE_BOX, SHADOW_PATH } from './geometry';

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
 * The picture around the pieces of a cube. By default it has the size of a cube
 * at rest; a turning layer and the shadow reach beyond it, so that nothing
 * around the cube moves during a turn. Its style knows how wide the picture is
 * compared to that size, as --cube-share.
 */
export function CubeFrame({
  shadow = false,
  width,
  label,
  className,
  box = CUBE_BOX,
  children,
}: CubeFrameProps & { box?: Box; children: ReactNode }) {
  return (
    <svg
      viewBox={`${box.left} ${box.top} ${box.width} ${box.height}`}
      width={width}
      height={width && (width * box.height) / box.width}
      style={{ '--cube-share': box.width / CUBE_BOX.width } as CSSProperties}
      className={cx(styles.cube, className)}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {shadow && <path d={SHADOW_PATH} className={styles.shadow} />}
      {children}
    </svg>
  );
}
