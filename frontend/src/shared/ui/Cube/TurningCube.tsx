import { type ReactNode, type Ref, useImperativeHandle, useLayoutEffect, useRef } from 'react';

import { parseMove } from '@/shared/lib/cubeState';

import { CubeFrame, type CubeFrameProps } from './CubeFrame';
import { createCubeTurner, type CubePose, type CubeTurner } from './cubeTurner';
import { ARROW_COLORS, arrowPath, BODY_STROKE, type CubeGround, cubeShapes } from './geometry';

/** What a component can tell its cube to do. */
export type TurningCubeHandle = Pick<CubeTurner, 'turn' | 'show'>;

export interface TurningCubeProps extends CubeFrameProps {
  /** Turns the cube, or shows another pose. */
  ref: Ref<TurningCubeHandle>;
  /** What it shows first. Later changes of this prop have no effect. */
  initial: CubePose;
  ground?: CubeGround;
  /** Draws an arrow in the direction of the move. */
  arrow?: boolean;
  onMove?: (move: string) => void;
  onRest?: () => void;
  /** Milliseconds for a quarter turn. */
  quarterTurn?: number;
  /** What lies on the cube, such as arrows from `topPath`. It does not turn with a layer. */
  children?: ReactNode;
}

const SVG = 'http://www.w3.org/2000/svg';

/** Sets only what has changed, so that the pieces that stand still cost nothing. */
function setAttribute(path: Element, name: string, value: string) {
  if (path.getAttribute(name) !== value) path.setAttribute(name, value);
}

function drawPose(group: SVGGElement, pose: CubePose, ground: CubeGround, arrow: boolean) {
  const turn = pose.move ? parseMove(pose.move) : undefined;
  const shapes = cubeShapes(
    pose.state,
    ground,
    turn && { ...turn, progress: pose.progress ?? 0 },
  ).map(({ d, fill, outlined }) => ({ d, fill, stroke: outlined ? fill : 'none' }));
  if (arrow && turn) shapes.push({ d: arrowPath(turn), ...ARROW_COLORS });

  while (group.childElementCount > shapes.length) group.lastElementChild?.remove();
  shapes.forEach(({ d, fill, stroke }, index) => {
    const path = group.children[index] ?? group.appendChild(document.createElementNS(SVG, 'path'));
    setAttribute(path, 'd', d);
    setAttribute(path, 'fill', fill);
    setAttribute(path, 'stroke', stroke);
  });
}

/**
 * A cube that turns its layers. It draws the frames of a turn itself instead of
 * rendering them with React, because the page around it would render again with
 * each of them.
 */
export function TurningCube({
  ref,
  initial,
  ground = 'mat',
  arrow = false,
  onMove,
  onRest,
  quarterTurn,
  children,
  ...frame
}: TurningCubeProps) {
  const groupRef = useRef<SVGGElement>(null);
  const poseRef = useRef(initial);
  const turnerRef = useRef<CubeTurner>(undefined);
  const propsRef = useRef({ ground, arrow, onMove, onRest, quarterTurn });

  // Other colours or an arrow do not interrupt a turn that is under way.
  useLayoutEffect(() => {
    propsRef.current = { ground, arrow, onMove, onRest, quarterTurn };
    if (groupRef.current) drawPose(groupRef.current, poseRef.current, ground, arrow);
  }, [ground, arrow, onMove, onRest, quarterTurn]);

  useLayoutEffect(() => {
    const turner = createCubeTurner(poseRef.current, {
      draw(pose) {
        poseRef.current = pose;
        const { ground, arrow } = propsRef.current;
        if (groupRef.current) drawPose(groupRef.current, pose, ground, arrow);
      },
      onMove: (move) => propsRef.current.onMove?.(move),
      onRest: () => propsRef.current.onRest?.(),
      quarterTurn: () => propsRef.current.quarterTurn,
    });
    turnerRef.current = turner;
    return () => turner.stop();
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      turn: (moves) => turnerRef.current?.turn(moves),
      show: (pose) => turnerRef.current?.show(pose),
    }),
    [],
  );

  return (
    <CubeFrame {...frame}>
      <g ref={groupRef} strokeWidth={BODY_STROKE} strokeLinejoin="round" paintOrder="stroke" />
      {children}
    </CubeFrame>
  );
}
