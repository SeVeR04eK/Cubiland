import {
  type Axis,
  type CubeState,
  cubeStateFromMoves,
  FACES,
  STICKER_POINTS,
} from '@/shared/lib/cubeState';

import { joinTurns } from './scrambleProgress';
import { stepNames } from './steps';

/** A turn of a connected cube. */
export interface CubeTurn {
  /** Such as "R" or "U'". The faces are named with white on top and green in front. */
  move: string;
  /** In milliseconds since the first turn. */
  at: number;
}

type Face = keyof CubeState;

interface Sticker {
  face: Face;
  index: number;
}

/** What has to be right for the steps of a solve that begins with the cross on this face. */
interface Goals {
  cross: Sticker[];
  /** The first two layers. */
  layers: Sticker[];
  opposite: Face;
}

const STICKERS = FACES.flatMap((face) =>
  Array.from({ length: 9 }, (_, index) => ({
    face,
    index,
    point: STICKER_POINTS[face](Math.floor(index / 3), index % 3),
  })),
);

const GOALS: Goals[] = FACES.map((face) => {
  const middle = STICKER_POINTS[face](1, 1);
  const axis = middle.findIndex((place) => place !== 0) as Axis;
  const side = Math.sign(middle[axis]);
  /** 1 in the layer of the face, 0 in the middle and -1 in the last layer. */
  const heightOf = (place: number) => Math.sign(place) * side;

  const layers = STICKERS.filter(({ point }) => heightOf(point[axis]) >= 0);
  return {
    layers,
    // The pieces with two stickers are at 0 on one of the axes, and centres on two.
    cross: layers.filter(
      ({ point }) =>
        heightOf(point[axis]) === 1 && point.filter((place) => place === 0).length === 1,
    ),
    opposite: STICKERS.find(({ point }) => point[axis] === -middle[axis])!.face,
  };
});

const isRight = (cube: CubeState, stickers: Sticker[]) =>
  stickers.every(({ face, index }) => cube[face][index] === cube[face][4]);

const isOneColor = (cube: CubeState, face: Face) => new Set(cube[face]).size === 1;

export const isSolved = (cube: CubeState) => FACES.every((face) => isOneColor(cube, face));

/**
 * After how many turns the cross, the first two layers and the orientation of the last
 * layer were done. The cross is the one whose two layers were finished first, whatever
 * its colour. Its edges leave their places while the pairs are solved, so the first time
 * counts.
 */
function stagesOf(scramble: string, turns: readonly CubeTurn[]): [number, number, number] {
  let cube = cubeStateFromMoves(scramble);
  const seen = GOALS.map((): { cross?: number; layers?: number; oriented?: number } => ({}));

  function look(count: number) {
    GOALS.forEach((goals, index) => {
      const stages = seen[index]!;
      if (isRight(cube, goals.cross)) stages.cross ??= count;
      if (!isRight(cube, goals.layers)) return;
      stages.layers ??= count;
      if (isOneColor(cube, goals.opposite)) stages.oriented ??= count;
    });
  }

  look(0);
  turns.forEach(({ move }, index) => {
    cube = cubeStateFromMoves(move, cube);
    look(index + 1);
  });
  const end = turns.length;
  const [first] = seen
    .map(({ cross = end, layers = end, oriented = end }): [number, number, number] => [
      cross,
      layers,
      oriented,
    ])
    .toSorted((a, b) => a[1] - b[1] || a[0] - b[0]);
  return first!;
}

interface CubeSolution {
  /** When each step but the last one ended; empty if only the solve is timed. */
  stepEnds: number[];
  /** The turns as text, with a step in each line. */
  text: string;
}

/** What a connected cube tells about a solve that the timer divides into so many steps. */
export function solutionOf(
  scramble: string,
  turns: readonly CubeTurn[],
  stepCount: number,
): CubeSolution {
  const written = (part: readonly CubeTurn[]) => joinTurns(part.map(({ move }) => move)).join(' ');
  if (stepCount === 1) return { stepEnds: [], text: written(turns) };

  const ends = stagesOf(scramble, turns).slice(0, stepCount - 1);
  const names = stepNames(stepCount);
  const lines = [...ends, turns.length].flatMap((end, index) => {
    // A step that was done by luck has no moves.
    const moves = written(turns.slice(ends[index - 1] ?? 0, end));
    return moves ? [`${moves} // ${names[index]}`] : [];
  });
  return { stepEnds: ends.map((end) => turns[end - 1]?.at ?? 0), text: lines.join('\n') };
}
