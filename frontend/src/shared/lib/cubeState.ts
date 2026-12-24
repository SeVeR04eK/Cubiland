type Face = 'U' | 'L' | 'F' | 'R' | 'B' | 'D';

/**
 * Stickers of each face, row by row, as colour initials: white, yellow, red,
 * orange, blue, green, and X for a piece that does not matter. Each face is seen
 * unfolded, with L, F, R and B in one row, U above F and D below it.
 */
export type CubeState = Record<Face, string>;

/** x points to the right, y up and z towards the viewer. */
export type Axis = 0 | 1 | 2;
export type Point = readonly [x: number, y: number, z: number];
export type Layer = -1 | 0 | 1;

/** A solved cube with white on top and green in front, as the WCA scrambles it. */
export const SOLVED_CUBE: CubeState = {
  U: 'WWWWWWWWW',
  L: 'OOOOOOOOO',
  F: 'GGGGGGGGG',
  R: 'RRRRRRRRR',
  B: 'BBBBBBBBB',
  D: 'YYYYYYYYY',
};

export const FACES = Object.keys(SOLVED_CUBE) as Array<keyof CubeState>;

/**
 * Where the sticker in each row and column of a face sits in space. Cubies are
 * at -1, 0 and 1, and a sticker lies outside its cubie, at 2 or -2 on the axis
 * its face points to.
 */
export const STICKER_POINTS: Record<keyof CubeState, (row: number, column: number) => Point> = {
  U: (row, column) => [column - 1, 2, row - 1],
  L: (row, column) => [-2, 1 - row, column - 1],
  F: (row, column) => [column - 1, 1 - row, 2],
  R: (row, column) => [2, 1 - row, 1 - column],
  B: (row, column) => [1 - column, 1 - row, -2],
  D: (row, column) => [column - 1, -2, 1 - row],
};

/** Each move without its suffix: the axis, the layers and the direction it turns. */
const MOVES: Record<string, { axis: Axis; layers: readonly Layer[]; direction: 1 | -1 }> = {
  R: { axis: 0, layers: [1], direction: 1 },
  L: { axis: 0, layers: [-1], direction: -1 },
  U: { axis: 1, layers: [1], direction: 1 },
  D: { axis: 1, layers: [-1], direction: -1 },
  F: { axis: 2, layers: [1], direction: 1 },
  B: { axis: 2, layers: [-1], direction: -1 },
  // Wide turns.
  r: { axis: 0, layers: [0, 1], direction: 1 },
  l: { axis: 0, layers: [-1, 0], direction: -1 },
  u: { axis: 1, layers: [0, 1], direction: 1 },
  d: { axis: 1, layers: [-1, 0], direction: -1 },
  f: { axis: 2, layers: [0, 1], direction: 1 },
  b: { axis: 2, layers: [-1, 0], direction: -1 },
  // Slices follow L, D and F.
  M: { axis: 0, layers: [0], direction: -1 },
  E: { axis: 1, layers: [0], direction: -1 },
  S: { axis: 2, layers: [0], direction: 1 },
  // Rotations of the whole cube follow R, U and F.
  x: { axis: 0, layers: [-1, 0, 1], direction: 1 },
  y: { axis: 1, layers: [-1, 0, 1], direction: 1 },
  z: { axis: 2, layers: [-1, 0, 1], direction: 1 },
};

/** Rotates a quarter turn clockwise, seen from the positive end of the axis. */
function quarterTurn(point: Point, axis: Axis): Point {
  const [x, y, z] = point;
  if (axis === 0) return [x, z, -y];
  if (axis === 1) return [-z, y, x];
  return [y, -x, z];
}

/** One move: which layers turn around which axis, and how far. */
export interface Turn {
  axis: Axis;
  layers: readonly Layer[];
  /** Quarter turns, positive if clockwise seen from the positive end of the axis. */
  quarters: number;
}

/** Reads one move, such as "R", "U2" or "Fw'", and throws an `Error` for anything else. */
export function parseMove(move: string): Turn {
  const [, letter = '', wide, amount, prime] = /^([A-Za-z])(w?)(2?)(['’]?)$/.exec(move) ?? [];
  // "Rw" is another way to write "r"; only face turns have it.
  const name = wide && 'RLUDFB'.includes(letter) ? letter.toLowerCase() : wide ? '' : letter;
  const turn = Object.hasOwn(MOVES, name) ? MOVES[name] : undefined;
  if (!turn) throw new Error(`Unknown move: ${move}`);

  const quarters = (amount ? 2 : 1) * (prime ? -1 : 1) * turn.direction;
  return { axis: turn.axis, layers: turn.layers, quarters };
}

/** Splits a scramble or an algorithm into its moves. */
export function splitMoves(moves: string): string[] {
  return moves.trim().split(/\s+/).filter(Boolean);
}

/** With wider gaps between the moves, where a line can still break. */
export function spacedMoves(moves: string): string {
  return splitMoves(moves).join('\u00a0 ');
}

/** The moves that undo the given ones: in reverse order, each turned back. */
export function invertMoves(moves: string): string {
  return splitMoves(moves)
    .reverse()
    .map((move) =>
      /['’]$/.test(move) ? move.slice(0, -1) : move.endsWith('2') ? move : `${move}'`,
    )
    .join(' ');
}

/**
 * Turns a scramble or an algorithm, such as "R U2 F'", into the cube it leads
 * to, ready for `Cube`. Starts from a solved cube unless `start` is given.
 * Understands face turns, wide turns (`r` or `Rw`), slices and rotations, and
 * throws an `Error` for anything else.
 */
export function cubeStateFromMoves(moves: string, start: CubeState = SOLVED_CUBE): CubeState {
  const turns = splitMoves(moves).map(parseMove);

  // Follow every sticker to where the moves take it.
  const colorAt = new Map<string, string>();
  for (const face of FACES) {
    [...start[face]].forEach((color, index) => {
      let point = STICKER_POINTS[face](Math.floor(index / 3), index % 3);
      for (const { axis, layers, quarters } of turns) {
        // Stickers at 2 and -2 belong to the outer layers.
        const layer = Math.max(-1, Math.min(1, point[axis])) as Layer;
        if (!layers.includes(layer)) continue;
        for (let quarter = 0; quarter < (quarters + 4) % 4; quarter += 1) {
          point = quarterTurn(point, axis);
        }
      }
      colorAt.set(point.join(), color);
    });
  }

  const end = { ...start };
  for (const face of FACES) {
    end[face] = Array.from(
      { length: 9 },
      (_, index) =>
        colorAt.get(STICKER_POINTS[face](Math.floor(index / 3), index % 3).join()) ?? '',
    ).join('');
  }
  return end;
}
