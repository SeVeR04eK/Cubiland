import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves } from './cubeState';
import { aboutFamousSolve, FAMOUS_SOLVES } from './famousSolves';

/** The moves of each solver, in the order of the list, as they were written down later. */
const SOLUTIONS = [
  "x' z' U' r' R2 U' R2 D' R2 U R' U' D' R' U' R L' U' L R' U R U R' U2 R U R D R' U2 R D' R'",
  "x' r' U F U' r U' r' U2 r' U r R U2 R2 U' R U R U2 R' U' F' r U R' U' r' F R",
  "x2 l2 F L' U' R U R' U2 R U L U' L' U L' U' L R U2 R' U' R U R' F R' F' r U R U' r' U",
  "x2 R' D D R' D L' U L D R' U' R D L U' L' U' R U R' d R' U' R r' U' R U' R' U U r U",
  "z y U R2 U' F' L F' U' L' U' R U R2 U R U2 R' U R U R' U' R U' R' U2 R U",
  "F' R' D' R y R U' R' u' U' R U R' y' L' U2 L U' L' U L d U R' U' R U R' U' R U' R U2 R2 F R F' R U2 R'",
  "x2 D' R' L2 U' F U' F' D' U' U' R' y' R' U' R y' R U' R' U' R U R' U' R' U' F' U F R U'",
  "x' y' U' R F R' U' D L' U2 L2 U' L' U R' U R R' U R U R' U' R F R U' R' U' R U R' F' R U' R U R U R U' R' U' R2 U",
  "z r' D R2 R U' R' U' L' U' L U' U' R U R' d' U' R U R' d' U' R U' R' L U' L' y' U' U' R' U2 R U' U' R' U R' F R F' U R U",
  "z2 D' L' R' F R D2 U2 L' U' L U' U' U' F' U' F U R U' R' y R U R' U' y U' U' R U R' U r U r' R U R' U' r U' r'",
];

describe('FAMOUS_SOLVES', () => {
  it.each(FAMOUS_SOLVES.map((solve, index) => ({ ...solve, solution: SOLUTIONS[index]! })))(
    'has the scramble of $solver for $time, which their moves solve',
    ({ scramble, solution }) => {
      const faces = Object.values(cubeStateFromMoves(`${scramble} ${solution}`));
      expect(faces.map((face) => new Set(face).size)).toEqual([1, 1, 1, 1, 1, 1]);
    },
  );

  it('is described in one sentence', () => {
    expect(aboutFamousSolve(FAMOUS_SOLVES[3]!)).toBe(
      'Max Park set a world record with it: 3.13 seconds at Pride in Long Beach 2023.',
    );
  });
});
