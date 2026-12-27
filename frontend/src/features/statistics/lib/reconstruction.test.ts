import { describe, expect, it } from 'vitest';

import { isUnsolved, readSolution, type Solution, solves } from './reconstruction';

const read = (text: string) => readSolution(text) as Solution;

describe('readSolution', () => {
  it('reads a step in each line with its name', () => {
    expect(read("x2 y // inspection\n\nR U' F2 // cross\r\n(U R U' R') Rw2 M'")).toEqual({
      steps: [
        { moves: ['x2', 'y'], name: 'inspection' },
        { moves: ['R', "U'", 'F2'], name: 'cross' },
        { moves: ['U', 'R', "U'", "R'", 'Rw2', "M'"], name: '' },
      ],
      turnCount: 9,
    });
  });

  it('keeps a line that has only a comment', () => {
    expect(read('// lucky last layer').steps).toEqual([{ moves: [], name: 'lucky last layer' }]);
  });

  it('knows the other marks that are used for a turn back', () => {
    expect(read('R’ U′ F´').steps[0]?.moves).toEqual(['R’', "U'", "F'"]);
  });

  it('names what is no move, and its line', () => {
    expect(readSolution("R U\n\nR U R'2")).toEqual({ wrongMove: "R'2", line: 3 });
    expect(readSolution('cross: R U')).toEqual({ wrongMove: 'cross:', line: 1 });
  });
});

describe('solves', () => {
  it('is true for a solved cube, however it is held', () => {
    expect(solves(read("U R' U'"), "U R U'", 'CUBE_3')).toBe(true);
    expect(solves(read("y\nU F' U'"), "U R U'", 'CUBE_3')).toBe(true);
    expect(solves(read("x2\nD R' D'"), "U R U'", 'CUBE_3')).toBe(true);
  });

  it('knows the other cubes', () => {
    expect(solves(read("U R' U'"), "U R U'", 'CUBE_2')).toBe(true);
    expect(solves(read("U Rw' U'"), "U Rw U'", 'CUBE_4')).toBe(true);
    // On a 4×4×4 a turn of the outer layer leaves the one inside it.
    expect(solves(read("U R' U'"), "U Rw U'", 'CUBE_4')).toBe(false);
  });

  it('says nothing about a scramble that cannot be read', () => {
    expect(isUnsolved(read('R'), 'U', 'CUBE_3')).toBe(true);
    expect(isUnsolved(read('R'), 'turn the top face', 'CUBE_3')).toBe(false);
  });

  it('is false when something is left to do', () => {
    expect(solves(read("U R'"), "U R U'", 'CUBE_3')).toBe(false);
  });
});
