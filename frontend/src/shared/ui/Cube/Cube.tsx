import { memo } from 'react';

import { parseMove } from '@/shared/lib/cubeState';

import { CubeFrame, type CubeFrameProps } from './CubeFrame';
import type { CubePose } from './cubeTurner';
import { arrowPath, type CubeGround, cubeShapes, drawnBox } from './geometry';
import { Shapes } from './Shapes';

export interface CubeProps extends CubePose, CubeFrameProps {
  /** The ground it stands on, which decides the grey of plain pieces. */
  ground?: CubeGround;
  /** Draws an arrow in the direction of the move, on the faces that can be seen. */
  arrow?: boolean;
  /** Counts a turned layer to the size of the picture, for a cube beside others. */
  fit?: boolean;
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
  fit = false,
  ...frame
}: CubeProps) {
  const turn = move ? parseMove(move) : undefined;
  const shapes = cubeShapes(state, ground, turn && { ...turn, progress });
  const arrowShape = arrow && turn ? arrowPath(turn) : undefined;

  return (
    <CubeFrame {...frame} box={fit ? drawnBox(shapes) : undefined}>
      <Shapes shapes={shapes} />
      {arrowShape && <path d={arrowShape} fill="#fff" />}
    </CubeFrame>
  );
});
