import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves, parseMove, SOLVED_CUBE } from '@/shared/lib/cubeState';

import { arrowPath, cubeShapes } from './geometry';

const PLAIN = { U: 'X'.repeat(9), L: '', F: 'X'.repeat(9), R: 'X'.repeat(9), B: '', D: '' };

function stickers(shapes: ReturnType<typeof cubeShapes>) {
  return shapes.filter((shape) => !shape.outlined);
}

/** Tones of the first sticker set, as the design has them. */
const TONES: Record<string, string> = {
  '--sticker-white-top': '#ffffff',
  '--sticker-white-front': '#edeff3',
  '--sticker-green-top': '#24c26f',
  '--sticker-green-front': '#12a259',
  '--sticker-green-right': '#0a7a42',
  '--sticker-red-front': '#de2f25',
  '--sticker-red-right': '#b3180f',
};

/** What a browser makes of a colour, with the first sticker set. */
function seen(fill: string): string {
  const colors = fill.replace(/var\((--[\w-]+)\)/g, (_, name: string) => TONES[name]!);
  const mixed = /^color-mix\(in srgb, #(\w{6}) ([\d.]+)%, #(\w{6})\)$/.exec(colors);
  if (!mixed) return colors;
  const [, to, percent, from] = mixed;
  const channel = (color: string, start: number) => parseInt(color.slice(start, start + 2), 16);
  const channels = [0, 2, 4].map((start) => {
    const [a, b] = [channel(from!, start), channel(to!, start)];
    return Math.round(a + ((b - a) * Number(percent)) / 100)
      .toString(16)
      .padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

describe('cubeShapes', () => {
  it('shows the three faces that point towards the viewer, each in its own tone', () => {
    const shapes = stickers(cubeShapes(SOLVED_CUBE, 'mat'));

    expect(shapes).toHaveLength(27);
    const fill = (key: string) => shapes.find((shape) => shape.key === key)?.fill;
    expect([fill('U4'), fill('F4'), fill('R4')]).toEqual([
      'var(--sticker-white-top)',
      'var(--sticker-green-front)',
      'var(--sticker-red-right)',
    ]);
  });

  it('draws pieces that do not matter for the ground the cube stands on', () => {
    const fills = (ground: 'mat' | 'sheet') =>
      new Set(cubeShapes(PLAIN, ground).flatMap((shape) => (shape.outlined ? [] : shape.fill)));

    expect(fills('mat')).toEqual(new Set(['#4b515d', '#3a3f49', '#2b2f37']));
    expect(fills('sheet')).toEqual(
      new Set(['var(--plain-top)', 'var(--plain-front)', 'var(--plain-right)']),
    );
  });

  // The colours are those of the design's pictures of a cube in the middle of a turn.
  it.each([
    ['R', 30 / 90, 'F2', '#23c16e'],
    ['R', 30 / 90, 'U2', '#eef0f4'],
    ['U', 45 / 90, 'R0', '#cd261c'],
    ['U', 24 / 90, 'F0', '#14a55b'],
  ])('lights a layer of %s as the design does', (move, progress, sticker, color) => {
    const shapes = cubeShapes(SOLVED_CUBE, 'mat', { ...parseMove(move), progress });

    expect(seen(shapes.find((shape) => shape.key === sticker)!.fill)).toBe(color);
  });

  it('shows the inside of the cube where a layer has turned away', () => {
    const inside = (move: string) =>
      cubeShapes(SOLVED_CUBE, 'mat', { ...parseMove(move), progress: 0.5 }).filter(
        (shape) => shape.fill === '#23262c',
      );

    expect(inside('U')).toHaveLength(1);
    expect(inside('M')).toHaveLength(2);
  });

  it('ends a turn where the next state begins', () => {
    const start = cubeStateFromMoves("R U F' L2");
    // Where the middle of each sticker is; its outline may begin at another corner.
    const place = (shapes: ReturnType<typeof cubeShapes>) =>
      stickers(shapes)
        .map(({ d, fill }) => {
          const numbers = (d.match(/-?[\d.]+/g) ?? []).map(Number);
          const middle = (offset: 0 | 1) => {
            const values = numbers.filter((_, index) => index % 2 === offset);
            return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length + 0.2);
          };
          return `${fill} ${middle(0)} ${middle(1)}`;
        })
        .sort();

    for (const move of ['R', "U'", 'F2', 'L', 'D', "B'", 'M', 'x']) {
      const turned = cubeShapes(start, 'mat', { ...parseMove(move), progress: 1 });
      const next = cubeShapes(cubeStateFromMoves(move, start), 'mat');
      expect(place(turned)).toEqual(place(next));
    }
  });
});

describe('arrowPath', () => {
  it('points the other way when the layer is turned back', () => {
    expect(arrowPath(parseMove('R'))).toBeDefined();
    expect(arrowPath(parseMove("R'"))).not.toBe(arrowPath(parseMove('R')));
  });

  it('goes around what turns when its face cannot be seen', () => {
    const arrows = (...moves: string[]) => new Set(moves.map((move) => arrowPath(parseMove(move))));

    // Two layers or the whole cube turn with the face that can be seen.
    expect(arrows('R', 'Rw', 'x').size).toBe(1);
    const others = arrows('R', 'L', 'M', 'Lw', 'U', 'D', 'E', 'Dw', 'F', 'B', 'S', 'Bw');
    expect(others.size).toBe(12);
    for (const arrow of others) expect(arrow).toMatch(/^M/);
  });
});
