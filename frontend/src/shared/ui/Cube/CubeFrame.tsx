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

const { left, top, width: boxWidth, height: boxHeight } = CUBE_BOX;

/**
 * The picture around the pieces of a cube. It always has the size of a cube at
 * rest; a turned layer and the shadow reach beyond it. So cubes beside each other
 * are equally large, and nothing around a cube moves during a turn.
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
      viewBox={`${left} ${top} ${boxWidth} ${boxHeight}`}
      width={width}
      height={width && (width * boxHeight) / boxWidth}
      className={cx(styles.cube, className)}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {shadow && <path d={SHADOW_PATH} className={styles.shadow} />}
      {children}
    </svg>
  );
}
