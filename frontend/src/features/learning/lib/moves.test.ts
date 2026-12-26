import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';

import type { LessonBlock } from '../api/types';
import { areCases, describeMove, passagesOf } from './moves';

describe('describeMove', () => {
  it.each([
    ['R', 'Right face. Its front edge moves up.'],
    ["U'", 'Upper face. Its front edge moves right.'],
    ['F2', 'Front face, half turn.'],
    ['Rw', 'Right face and the layer beside it. Their front edge moves up.'],
    ["Dw'", 'Down face and the layer beside it. Their front edge moves left.'],
    ['Fw2', 'Front face and the layer beside it, half turn.'],
    ["r'", 'Right face and the layer beside it. Their front edge moves down.'],
    ['f2', 'Front face and the layer beside it, half turn.'],
    ["M'", "The layer between left and right. It turns like L'."],
    ['x', 'The whole cube. It turns like R.'],
    ['y2', 'The whole cube, half turn.'],
  ])('says what %s does', (move, text) => {
    expect(describeMove(move)).toBe(text);
  });
});

describe('passagesOf', () => {
  const blocks: LessonBlock[] = [
    { type: 'paragraph', text: 'Hold the cube.' },
    { type: 'moves', notation: "R U R' U'", description: 'Repeat the four moves.' },
    { type: 'moves', notation: 'F2', description: 'Sends the edge down.' },
  ];

  it('goes on from move to move, and begins every passage with the same cube', () => {
    const moves = passagesOf(blocks, {}).flat();

    expect(moves.map(({ move }) => move)).toEqual(['R', 'U', "R'", "U'", 'F2']);
    expect(moves[0]?.state).toEqual(SOLVED_CUBE);
    expect(moves[2]?.state).toEqual(cubeStateFromMoves('R U'));
    expect(moves[4]?.state).toEqual(SOLVED_CUBE);
  });

  it('begins with the cube of the lesson', () => {
    const start = cubeStateFromMoves('R');

    expect(passagesOf(blocks, { start })[1]?.[0]?.state).toEqual(start);
  });

  it('begins each passage where its moves lead to the end of the lesson', () => {
    const [sequence, single] = passagesOf(blocks, { end: SOLVED_CUBE });

    expect(sequence?.[0]?.state).toEqual(cubeStateFromMoves("U R U' R'"));
    expect(single?.[0]?.state).toEqual(cubeStateFromMoves('F2'));
  });

  it('takes the words for a single move from the lesson', () => {
    const moves = passagesOf(blocks, {}).flat();

    expect(moves[1]?.description).toBe('Upper face. Its front edge moves left.');
    expect(moves[4]?.description).toBe('Sends the edge down.');
  });
});

describe('areCases', () => {
  const passages = (...notations: string[]) =>
    passagesOf(
      notations.map((notation) => ({ type: 'moves', notation, description: 'Turn.' })),
      {},
    );

  it.each([
    [false, 'one sequence', passages("R U R'")],
    [false, 'single moves', passages('R', 'U', 'F')],
    [true, 'several sequences', passages("R U R'", "F' U' F")],
    [true, 'a move among sequences', passages('F2', "R U R'")],
  ])('is %s for %s', (expected, _, found) => {
    expect(areCases(found)).toBe(expected);
  });
});
