import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves, invertMoves, SOLVED_CUBE } from './cubeState';

describe('cubeStateFromMoves', () => {
  it('leaves the cube solved without moves', () => {
    expect(cubeStateFromMoves('')).toEqual(SOLVED_CUBE);
  });

  it('turns the scramble of the design into the cube it shows', () => {
    expect(cubeStateFromMoves("L2 D' F' U L2 B' D R' U2 R2 F R2 B L2 B R2 B' D2 L2 F2")).toEqual({
      U: 'BWYYWRBBB',
      L: 'RGRWOWBBO',
      F: 'YWOOGGWGY',
      R: 'WYRRRYOYW',
      B: 'GGWBBRROY',
      D: 'GOGRYOOBG',
    });
  });

  it('flips every edge in place with the superflip', () => {
    expect(cubeStateFromMoves("U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2")).toEqual({
      U: 'WBWOWRWGW',
      L: 'OWOBOGOYO',
      F: 'GWGOGRGYG',
      R: 'RWRGRBRYR',
      B: 'BWBRBOBYB',
      D: 'YGYOYRYBY',
    });
  });

  it.each([
    ['R', { U: 'WWGWWGWWG', F: 'GGYGGYGGY', D: 'YYBYYBYYB', B: 'WBBWBBWBB' }],
    ['L', { U: 'BWWBWWBWW', F: 'WGGWGGWGG', D: 'GYYGYYGYY', B: 'BBYBBYBBY' }],
    ['U', { F: 'RRRGGGGGG', L: 'GGGOOOOOO', B: 'OOOBBBBBB', R: 'BBBRRRRRR' }],
    ['D', { F: 'GGGGGGOOO', L: 'OOOOOOBBB', B: 'BBBBBBRRR', R: 'RRRRRRGGG' }],
    ['F', { U: 'WWWWWWOOO', R: 'WRRWRRWRR', D: 'RRRYYYYYY', L: 'OOYOOYOOY' }],
    ['B', { U: 'RRRWWWWWW', R: 'RRYRRYRRY', D: 'YYYYYYOOO', L: 'WOOWOOWOO' }],
  ])('turns the face of %s clockwise', (move, changed) => {
    expect(cubeStateFromMoves(move)).toEqual({ ...SOLVED_CUBE, ...changed });
  });

  it.each([
    ["R'", 'R R R'],
    ['R2', 'R R'],
    ["R2'", 'R2'],
    ['R’', "R'"],
    ['r', 'Rw'],
    ['r', "R M'"],
    ['l', 'L M'],
    ['u', "U E'"],
    ['d', 'D E'],
    ['f', 'F S'],
    ['b', "B S'"],
    ['x', "R M' L'"],
    ['y', "U E' D'"],
    ['z', "F S B'"],
  ])('reads %s as %s', (moves, same) => {
    // Start from a scrambled cube, so that every sticker counts.
    const scrambled = cubeStateFromMoves("R U F' L2 D B'");
    expect(cubeStateFromMoves(moves, scrambled)).toEqual(cubeStateFromMoves(same, scrambled));
  });

  it('continues from the given cube', () => {
    const start = cubeStateFromMoves("R U R' U'");
    expect(cubeStateFromMoves("U R U' R'", start)).toEqual(SOLVED_CUBE);
  });

  it.each(['Q', 'R3', 'Mw', 'xw', 'RU', '(R', '2R'])('rejects the unknown move %s', (move) => {
    expect(() => cubeStateFromMoves(`R ${move} U`)).toThrow(`Unknown move: ${move}`);
  });

  it.each([
    ["R U R' U'", "U R U' R'"],
    ['F2 B’', 'B F2'],
    ["Rw M' S x y' z2", "z2 y x' S' M Rw'"],
    ['', ''],
  ])('undoes %s with %s', (moves, inverse) => {
    expect(invertMoves(moves)).toBe(inverse);
    expect(cubeStateFromMoves(`${moves} ${inverse}`)).toEqual(SOLVED_CUBE);
  });
});
