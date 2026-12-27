import {
  type Axis,
  type CubeState,
  FACES,
  type Layer,
  type Point,
  STICKER_POINTS,
  type Turn,
} from '@/shared/lib/cubeState';

/*
 * The proportions of the cube pictures in the design. The cube is seen from
 * above its front right corner, in an isometric projection. All lengths are in
 * cubies, and one cubie is UNIT long in the picture.
 */
export const UNIT = 100;
const COS_30 = Math.sqrt(3) / 2;
const STICKER_HALF = 0.455;
const STICKER_RADIUS = 0.13;
const BODY_INSET = 0.035;
export const BODY_STROKE = 0.0858 * UNIT;
/** Distance of a cubic Bézier's control point that draws a quarter of a circle. */
const ARC = 0.5523;

/** Where the light comes from: above, and a little from the left of the front. */
const LIGHT: Point = [-0.375, 1.787, 1];

const BODY = '#0b0c0e';
/** The inside of the cube, seen where a layer has turned away. */
const INSIDE = '#23262c';

type Tones = readonly [top: string, front: string, right: string];

/** The tones of the sticker set in use, from looks.css. */
const tonesOf = (color: string): Tones => [
  `var(--sticker-${color}-top)`,
  `var(--sticker-${color}-front)`,
  `var(--sticker-${color}-right)`,
];

const TONES: Record<string, Tones> = {
  W: tonesOf('white'),
  Y: tonesOf('yellow'),
  G: tonesOf('green'),
  B: tonesOf('blue'),
  R: tonesOf('red'),
  O: tonesOf('orange'),
};

/** Pieces that do not matter are dark on the mat. On the sheet the theme decides. */
const PLAIN_TONES: Record<CubeGround, Tones> = {
  mat: ['#4b515d', '#3a3f49', '#2b2f37'],
  sheet: ['var(--plain-top)', 'var(--plain-front)', 'var(--plain-right)'],
};

/** The colours of a pattern that is still to be earned. */
const PALE_TONES: Record<string, Tones> = {
  W: ['#ffffff', '#f3f5f8', '#e9ecf1'],
  Y: ['#e6eaef', '#dadfe6', '#d0d6df'],
  O: ['#d6dbe3', '#ccd2db', '#c3cad4'],
  G: ['#cdd3dc', '#c3cad4', '#b9c1cc'],
  B: ['#bcc4cf', '#b2bac6', '#a8b1be'],
  R: ['#afb8c4', '#a5aebb', '#9aa4b2'],
};

export type CubeGround = 'mat' | 'sheet';

/** A turn that is under way: 0 has not begun, 1 is complete. */
export interface TurnInProgress extends Turn {
  progress: number;
}

/** A part of the picture. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Shape {
  key: string;
  d: string;
  fill: string;
  /** Bodies have an outline in their own colour, which rounds their corners. */
  outlined?: boolean;
}

/** Turns a point clockwise, seen from the positive end of the axis. */
function rotate([x, y, z]: Point, axis: Axis, angle: number): Point {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  if (axis === 0) return [x, y * cos + z * sin, z * cos - y * sin];
  if (axis === 1) return [x * cos - z * sin, y, z * cos + x * sin];
  return [x * cos + y * sin, y * cos - x * sin, z];
}

function project([x, y, z]: Point): string {
  const left = (x - z) * COS_30 * UNIT;
  const top = ((x + z) / 2 - y) * UNIT;
  return `${left.toFixed(1)} ${top.toFixed(1)}`;
}

function mix(from: string, to: string, share: number): string {
  const percent = Number((100 * share).toFixed(1));
  if (percent === 0) return from;
  // Left to the browser, because the colours are those of the set in use.
  return percent === 100 ? to : `color-mix(in srgb, ${to} ${percent}%, ${from})`;
}

/** The tone of a sticker that faces the given way. */
function shade([top, front, right]: Tones, normal: Point): string {
  const light = normal[0] * LIGHT[0] + normal[1] * LIGHT[1] + normal[2] * LIGHT[2];
  if (light >= LIGHT[2]) {
    return mix(front, top, Math.min(1, (light - LIGHT[2]) / (LIGHT[1] - LIGHT[2])));
  }
  return mix(front, right, Math.min(1, (LIGHT[2] - light) / (LIGHT[2] - LIGHT[0])));
}

function add(a: Point, b: Point, length = 1): Point {
  return [a[0] + b[0] * length, a[1] + b[1] * length, a[2] + b[2] * length];
}

function unitVector(axis: Axis, length: number): Point {
  return [axis === 0 ? length : 0, axis === 1 ? length : 0, axis === 2 ? length : 0];
}

/** The four corners of a rectangle, in order, and the directions of its sides. */
function corners(center: Point, u: Point, v: Point, halfU: number, halfV: number) {
  const signs = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  return signs.map(([a, b]) => add(add(center, u, a * halfU), v, b * halfV));
}

function polygonPath(points: readonly Point[]): string {
  return `M${points.map(project).join('L')}Z`;
}

/** A square with round corners, as a path that is still exact when projected. */
function stickerPath(center: Point, u: Point, v: Point, turned: (point: Point) => Point): string {
  const points = corners(center, u, v, STICKER_HALF, STICKER_HALF);
  const steps = points.map((corner, index) => {
    const before = points[(index + 3) % 4] as Point;
    const after = points[(index + 1) % 4] as Point;
    const towards = (point: Point, distance: number) =>
      add(corner, add(point, corner, -1), distance / (2 * STICKER_HALF));
    const curve = [
      towards(before, STICKER_RADIUS),
      towards(before, STICKER_RADIUS * (1 - ARC)),
      towards(after, STICKER_RADIUS * (1 - ARC)),
      towards(after, STICKER_RADIUS),
    ].map((point) => project(turned(point)));
    return `${index === 0 ? 'M' : 'L'}${curve[0]}C${curve.slice(1).join(' ')}`;
  });
  return `${steps.join('')}Z`;
}

/** A part of the cube that moves as one: neighbouring layers along an axis. */
interface Slab {
  layers: readonly Layer[];
  turning: boolean;
}

function slabs(turn: TurnInProgress | undefined): Slab[] {
  if (!turn) return [{ layers: [-1, 0, 1], turning: false }];
  const result: { layers: Layer[]; turning: boolean }[] = [];
  for (const layer of [-1, 0, 1] as const) {
    const turning = turn.layers.includes(layer);
    const last = result.at(-1);
    if (last && last.turning === turning) last.layers.push(layer);
    else result.push({ layers: [layer], turning });
  }
  return result;
}

/** Whether a face that points this way can be seen. */
function isVisible(normal: Point): boolean {
  return normal[0] + normal[1] + normal[2] > 0.001;
}

/**
 * Everything that is drawn for a cube, from back to front. The viewer looks
 * from the positive end of every axis, so drawing the layers along the axis of
 * the turn in order puts the nearer ones on top.
 */
export function cubeShapes(
  state: CubeState,
  ground: CubeGround,
  turn?: TurnInProgress,
  isPale = false,
): Shape[] {
  const axis: Axis = turn?.axis ?? 1;
  const angle = turn ? (turn.quarters * turn.progress * Math.PI) / 2 : 0;
  const shapes: Shape[] = [];

  for (const { layers, turning } of slabs(turn)) {
    const turned = (point: Point) => (turning ? rotate(point, axis, angle) : point);
    const from = (layers[0] ?? 0) - 0.5;
    const to = (layers.at(-1) ?? 0) + 0.5;

    for (const side of [1, 0, 2] as const) {
      for (const direction of [1, -1]) {
        if (!isVisible(turned(unitVector(side, direction)))) continue;
        const [first, second] = ([0, 1, 2] as const).filter((other) => other !== side) as [
          Axis,
          Axis,
        ];
        const middle = (from + to) / 2;
        const alongAxis = side === axis;
        const position = alongAxis ? (direction > 0 ? to : from) : direction * 1.5;
        const center = add(unitVector(side, position), unitVector(axis, alongAxis ? 0 : middle));
        const half = (other: Axis) => (other === axis ? (to - from) / 2 : 1.5) - BODY_INSET;
        const outline = corners(
          center,
          unitVector(first, 1),
          unitVector(second, 1),
          half(first),
          half(second),
        ).map(turned);
        shapes.push({
          key: `body ${layers.join()} ${side} ${direction}`,
          d: polygonPath(outline),
          fill: Math.abs(position) < 1.5 ? INSIDE : BODY,
          outlined: true,
        });
      }
    }

    for (const face of FACES) {
      [...state[face]].forEach((color, index) => {
        const point = STICKER_POINTS[face](Math.floor(index / 3), index % 3);
        const layer = Math.max(-1, Math.min(1, point[axis])) as Layer;
        const tones = color === 'X' ? PLAIN_TONES[ground] : (isPale ? PALE_TONES : TONES)[color];
        if (!tones || !layers.includes(layer)) return;

        const side = point.findIndex((value) => Math.abs(value) === 2) as Axis;
        const direction = Math.sign(point[side]);
        const normal = turned(unitVector(side, direction));
        if (!isVisible(normal)) return;

        const [first, second] = ([0, 1, 2] as const).filter((other) => other !== side) as [
          Axis,
          Axis,
        ];
        const center = point.map((value) =>
          Math.abs(value) === 2 ? direction * 1.5 : value,
        ) as unknown as Point;
        shapes.push({
          key: `${face}${index}`,
          d: stickerPath(center, unitVector(first, 1), unitVector(second, 1), turned),
          fill: shade(tones, normal),
        });
      });
    }
  }
  return shapes;
}

/**
 * A shape that lies on the top of a cube at rest. Its points are counted in
 * pieces from the middle of the top: to the right, and towards the viewer.
 */
export function topPath(points: readonly (readonly [x: number, z: number])[]): string {
  return polygonPath(points.map(([x, z]) => [x, 1.5, z]));
}

/** One piece of a solved cube, wherever it lies, with the stickers it has there. */
export function pieceShapes(
  place: Point,
  stickers: { U?: string; F?: string; R?: string },
): Shape[] {
  const sides = [
    [1, stickers.U],
    [2, stickers.F],
    [0, stickers.R],
  ] as const;
  const faces = sides.map(([side, color]) => {
    const [first, second] = ([0, 1, 2] as const).filter((other) => other !== side) as [Axis, Axis];
    const normal = unitVector(side, 1);
    return {
      color,
      normal,
      center: add(place, normal, 0.5),
      u: unitVector(first, 1),
      v: unitVector(second, 1),
    };
  });
  const half = 0.5 - BODY_INSET;
  const key = place.join();
  return [
    ...faces.map(({ normal, center, u, v }) => ({
      key: `${key} body ${normal.join()}`,
      d: polygonPath(corners(center, u, v, half, half)),
      fill: BODY,
      outlined: true,
    })),
    ...faces.flatMap(({ color, normal, center, u, v }) => {
      const tones = color && TONES[color];
      if (!tones) return [];
      return {
        key: `${key} ${normal.join()}`,
        d: stickerPath(center, u, v, (point) => point),
        fill: shade(tones, normal),
      };
    }),
  ];
}

const SHADOW_HALF = 1.52;
const SHADOW_FLOOR = -1.555;
const SHADOW_SHIFT: Point = [1.05, 0, -0.2];

/** The flat shadow on the mat, to the right of the cube. */
export const SHADOW_PATH = (() => {
  const floor = (x: number, z: number): Point => [x * SHADOW_HALF, SHADOW_FLOOR, z * SHADOW_HALF];
  return polygonPath([
    floor(-1, -1),
    add(floor(-1, -1), SHADOW_SHIFT),
    add(floor(1, -1), SHADOW_SHIFT),
    add(floor(1, 1), SHADOW_SHIFT),
    floor(1, 1),
    floor(-1, 1),
  ]);
})();

/** The size of an arrow in cubies, and its place on its circle in degrees. */
interface Arrow {
  radius: number;
  start: number;
  sweep: number;
  headSweep: number;
  /** How far the head reaches to both sides, and where its point is. */
  head: readonly [outer: number, inner: number, point: number];
}

/** Lies on a face that can be seen. A clockwise turn begins elsewhere on each of them. */
const onFace = (axis: Axis): Arrow => ({
  radius: 1.02,
  start: [-106.5, -14.5, 75.5][axis]!,
  sweep: 119,
  headSweep: 22.8,
  head: [1.294, 0.679, 0.97],
});
/** Bends around the edge between the two sides of a layer that can be seen. */
const AROUND: Arrow = {
  radius: 2.36,
  start: -3,
  sweep: 82,
  headSweep: 14,
  head: [2.68, 2.04, 2.34],
};
const ARROW_HALF_WIDTH = 0.0925;

/**
 * An arrow that shows the direction of a turn. It lies on the turning face. If
 * that points away from the viewer, or is inside the cube, the arrow goes around
 * the middle of what turns instead.
 */
export function arrowPath({ axis, layers, quarters }: Turn): string {
  const isOnFace = layers.includes(1);
  const { radius, start, sweep, headSweep, head } = isOnFace ? onFace(axis) : AROUND;
  const height = isOnFace
    ? 1.58
    : layers.reduce<number>((sum, layer) => sum + layer, 0) / layers.length;
  const clockwise = quarters > 0;
  const total = sweep + headSweep;
  // The plane of the arrow, with angles that grow clockwise.
  const at = (distance: number, along: number): Point => {
    const angle = ((clockwise ? start + along : start + total - along) * Math.PI) / 180;
    const u = distance * Math.cos(angle);
    const v = distance * Math.sin(angle);
    if (axis === 0) return [height, v, u];
    if (axis === 1) return [u, height, v];
    return [v, u, height];
  };

  const steps = Array.from({ length: 25 }, (_, index) => (index / 24) * sweep);
  return polygonPath([
    ...steps.map((step) => at(radius + ARROW_HALF_WIDTH, step)),
    at(head[0], sweep),
    at(head[2], total),
    at(head[1], sweep),
    ...steps.reverse().map((step) => at(radius - ARROW_HALF_WIDTH, step)),
  ]);
}

/** White on every ground: its outline separates it from white stickers. */
export const ARROW_COLORS = { fill: '#fff', stroke: BODY };

const HALF_WIDTH = (3 - BODY_INSET) * COS_30 * UNIT + BODY_STROKE / 2;
const TOP = (3 - BODY_INSET) * UNIT + BODY_STROKE / 2;
const BOTTOM = (3 - 1.5 * BODY_INSET) * UNIT + BODY_STROKE / 2;
/** The box around a cube that is not turning, without its shadow. */
export const CUBE_BOX: Box = {
  left: -HALF_WIDTH,
  top: -TOP,
  width: 2 * HALF_WIDTH,
  height: TOP + BOTTOM,
};
