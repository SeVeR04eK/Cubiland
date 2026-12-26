import { memo } from 'react';

import { parseMove } from '@/shared/lib/cubeState';

import { CubeFrame, type CubeFrameProps } from './CubeFrame';
import type { CubePose } from './cubeTurner';
import { ARROW_COLORS, arrowPath, BODY_STROKE, type CubeGround, cubeShapes } from './geometry';
import { Shapes } from './Shapes';

export interface CubeProps extends CubePose, CubeFrameProps {
  /** The ground it stands on, which decides the grey of plain pieces. */
  ground?: CubeGround;
  /** Draws an arrow in the direction of the move. */
  arrow?: boolean;
  /** Shows the colours as greys, for a pattern that is still to be earned. */
  pale?: boolean;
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
  pale = false,
  ...frame
}: CubeProps) {
  const turn = move ? parseMove(move) : undefined;
  const shapes = cubeShapes(state, ground, turn && { ...turn, progress }, pale);

  return (
    <CubeFrame {...frame}>
      <Shapes shapes={shapes} />
      {arrow && turn && (
        <path
          d={arrowPath(turn)}
          {...ARROW_COLORS}
          strokeWidth={BODY_STROKE}
          strokeLinejoin="round"
          paintOrder="stroke"
        />
      )}
    </CubeFrame>
  );
});
