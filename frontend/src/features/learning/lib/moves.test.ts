import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';

import type { LessonBlock } from '../api/types';
import { describeMove, lessonMoves } from './moves';

describe('describeMove', () => {
  it.each([
    ['R', 'Right face. Its front edge moves up.'],
    ["U'", 'Upper face. Its front edge moves right.'],
    ['F2', 'Front face, half turn.'],
    ['x', ''],
    ['Rw', ''],
  ])('says what %s does', (move, text) => {
    expect(describeMove(move)).toBe(text);
  });
});

describe('lessonMoves', () => {
  const blocks: LessonBlock[] = [
    { type: 'paragraph', text: 'Hold the cube.' },
    { type: 'moves', notation: "R U R' U'", description: 'Repeat the four moves.' },
    { type: 'moves', notation: 'F2', description: 'Sends the edge down.' },
  ];

  it('goes on from move to move, and begins every passage with the same cube', () => {
    const moves = lessonMoves(blocks, SOLVED_CUBE);

    expect(moves.map(({ move }) => move)).toEqual(['R', 'U', "R'", "U'", 'F2']);
    expect(moves[0]?.state).toEqual(SOLVED_CUBE);
    expect(moves[2]?.state).toEqual(cubeStateFromMoves('R U'));
    expect(moves[4]?.state).toEqual(SOLVED_CUBE);
  });

  it('takes the words for a single move from the lesson', () => {
    const moves = lessonMoves(blocks, SOLVED_CUBE);

    expect(moves[1]?.description).toBe('Upper face. Its front edge moves left.');
    expect(moves[4]?.description).toBe('Sends the edge down.');
  });
});
