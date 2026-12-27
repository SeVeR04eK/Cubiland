import { describe, expect, it } from 'vitest';

import {
  isPuzzle,
  puzzleInAddress,
  puzzleName,
  PUZZLES,
  scrambledCube,
  solvedPuzzle,
  titleFor,
} from './puzzles';

describe('the cubes', () => {
  it('have names for people and for addresses', () => {
    expect(PUZZLES.map(puzzleName)).toEqual(['2×2×2', '3×3×3', '4×4×4']);
    expect(PUZZLES.map(puzzleInAddress)).toEqual(['2x2x2', '3x3x3', '4x4x4']);
  });

  it('are named in a title, except the usual one', () => {
    expect(titleFor('CUBE_3', 'Personal best')).toBe('Personal best');
    expect(titleFor('CUBE_4', 'Personal best')).toBe('4×4×4 personal best');
  });

  it('are told from the id of a session', () => {
    expect(isPuzzle('CUBE_2')).toBe(true);
    expect(isPuzzle('9a8b2f0e-0000-4000-8000-000000000000')).toBe(false);
    expect(isPuzzle(null)).toBe(false);
  });
});

describe('scrambledCube', () => {
  it('has as many stickers as the cube', () => {
    expect(PUZZLES.map((puzzle) => scrambledCube('R', puzzle)?.F)).toEqual([
      'GYGY',
      'GGYGGYGGY',
      'GGGYGGGYGGGYGGGY',
    ]);
    expect(solvedPuzzle('CUBE_2').U).toBe('WWWW');
  });

  it('turns two layers of a 4×4×4 with a wide move', () => {
    expect(scrambledCube('Rw', 'CUBE_4')?.F).toBe('GGYYGGYYGGYYGGYY');
    expect(scrambledCube('Uw2', 'CUBE_4')?.F).toBe('BBBBBBBBGGGGGGGG');
  });

  // From the wiki of the community: it swaps the front and the back edges, and the sides.
  it('knows what an algorithm of the 4×4×4 does', () => {
    const cube = scrambledCube('Rw2 R2 U2 Rw2 R2 Uw2 Rw2 R2 Uw2', 'CUBE_4');
    expect(cube).toEqual({
      ...solvedPuzzle('CUBE_4'),
      L: `RRRR${'O'.repeat(12)}`,
      F: `BGGB${'G'.repeat(12)}`,
      R: `OOOO${'R'.repeat(12)}`,
      B: `GBBG${'B'.repeat(12)}`,
    });
  });

  it.each([
    ['turn the top face clockwise by 90 degrees', 'CUBE_3'],
    ['R U M', 'CUBE_4'],
    ['Rw U', 'CUBE_2'],
  ] as const)('is null for "%s" on a %s', (scramble, puzzle) => {
    expect(scrambledCube(scramble, puzzle)).toBeNull();
  });
});
