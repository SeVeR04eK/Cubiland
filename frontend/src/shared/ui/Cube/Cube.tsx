import { memo } from 'react';

import { parseMove } from '@/shared/lib/cubeState';

import { CubeFrame, type CubeFrameProps } from './CubeFrame';
import type { CubePose } from './cubeTurner';
import { arrowPath, BODY_STROKE, type CubeGround, cubeShapes } from './geometry';

export interface CubeProps extends CubePose, CubeFrameProps {
  /** The ground it stands on, which decides the grey of plain pieces. */
  ground?: CubeGround;
  /** Draws an arrow in the direction of the move, on the faces that can be seen. */
  arrow?: boolean;
}

/**
 * A cube in space that shows a real state, also in the middle of a turn. For
 * one that moves, use TurningCube.
 */
export const Cube = memo(function Cube({
  state,
  move,
  progress = 0,
  ground = 'mat',
  arrow = false,
  ...frame
}: CubeProps) {
  const turn = move ? parseMove(move) : undefined;
  const arrowShape = arrow && turn ? arrowPath(turn) : undefined;

  return (
    <CubeFrame {...frame}>
      {cubeShapes(state, ground, turn && { ...turn, progress }).map((shape) => (
        <path
          key={shape.key}
          d={shape.d}
          fill={shape.fill}
          stroke={shape.outlined ? shape.fill : undefined}
          strokeWidth={BODY_STROKE}
          strokeLinejoin="round"
        />
      ))}
      {arrowShape && <path d={arrowShape} fill="#fff" />}
    </CubeFrame>
  );
});
