import type { Point } from '@/shared/lib/cubeState';

import { CubeFrame, type CubeFrameProps } from './CubeFrame';
import { pieceShapes } from './geometry';
import styles from './LostCornerCube.module.css';
import { Shapes } from './Shapes';

/** Where the lost corner lies: on the mat, in front of the cube on the right. */
const LOST: Point = [2.75, -1, 1.55];

/** The pieces that can be seen, without the corner in front, from back to front. */
const PIECES = [-1, 0, 1]
  .flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): Point => [x, y, z])))
  .filter((place) => place.includes(1) && place.some((value) => value !== 1))
  .sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]))
  .flatMap((place) =>
    pieceShapes(place, {
      U: place[1] === 1 ? 'W' : undefined,
      F: place[2] === 1 ? 'G' : undefined,
      R: place[0] === 1 ? 'R' : undefined,
    }),
  );
const CORNER = pieceShapes(LOST, { U: 'W', F: 'G', R: 'R' });

/** A solved cube that has lost a corner, for a page that does not exist. */
export function LostCornerCube(props: CubeFrameProps) {
  return (
    <CubeFrame shadow {...props}>
      <Shapes shapes={PIECES} />
      <g className={styles.corner}>
        <Shapes shapes={CORNER} />
      </g>
    </CubeFrame>
  );
}
