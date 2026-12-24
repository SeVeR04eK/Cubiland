import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves, parseMove, SOLVED_CUBE } from '@/shared/lib/cubeState';

import { arrowPath, CUBE_BOX, cubeShapes, drawnBox } from './geometry';

const PLAIN = { U: 'X'.repeat(9), L: '', F: 'X'.repeat(9), R: 'X'.repeat(9), B: '', D: '' };

function stickers(shapes: ReturnType<typeof cubeShapes>) {
  return shapes.filter((shape) => !shape.outlined);
}

describe('cubeShapes', () => {
  it('shows the three faces that point towards the viewer, each in its own tone', () => {
    const shapes = stickers(cubeShapes(SOLVED_CUBE, 'mat'));

    expect(shapes).toHaveLength(27);
    const fill = (key: string) => shapes.find((shape) => shape.key === key)?.fill;
    expect([fill('U4'), fill('F4'), fill('R4')]).toEqual(['#ffffff', '#12a259', '#b3180f']);
  });

  it('draws pieces that do not matter for the ground the cube stands on', () => {
    const fills = (ground: 'mat' | 'sheet') =>
      new Set(cubeShapes(PLAIN, ground).flatMap((shape) => (shape.outlined ? [] : shape.fill)));

    expect(fills('mat')).toEqual(new Set(['#4b515d', '#3a3f49', '#2b2f37']));
    expect(fills('sheet')).toEqual(new Set(['#e3e7ed', '#cdd3dc', '#b3bac6']));
  });

  // The colours are those of the design's pictures of a cube in the middle of a turn.
  it.each([
    ['R', 30 / 90, 'F2', '#23c16e'],
    ['R', 30 / 90, 'U2', '#eef0f4'],
    ['U', 45 / 90, 'R0', '#cd261c'],
    ['U', 24 / 90, 'F0', '#14a55b'],
  ])('lights a layer of %s as the design does', (move, progress, sticker, color) => {
    const shapes = cubeShapes(SOLVED_CUBE, 'mat', { ...parseMove(move), progress });

    expect(shapes.find((shape) => shape.key === sticker)?.fill).toBe(color);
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

  it('is left out on faces that point away from the viewer', () => {
    for (const move of ['L', 'D', 'B', 'M', 'r']) {
      expect(arrowPath(parseMove(move))).toBeUndefined();
    }
  });
});

describe('drawnBox', () => {
  it('is the box of the cube while nothing turns', () => {
    const box = drawnBox(cubeShapes(SOLVED_CUBE, 'mat'));

    for (const side of ['left', 'top', 'width', 'height'] as const) {
      expect(box[side]).toBeCloseTo(CUBE_BOX[side], 0);
    }
  });

  it('is wider where a turned layer sticks out', () => {
    const box = drawnBox(cubeShapes(SOLVED_CUBE, 'mat', { ...parseMove('R'), progress: 1 / 3 }));

    expect(box.width).toBeGreaterThan(CUBE_BOX.width * 1.05);
  });
});
