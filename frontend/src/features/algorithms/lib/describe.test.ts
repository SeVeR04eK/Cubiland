import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves } from '@/shared/lib/cubeState';

import { ALGORITHMS } from './algorithms';
import { learningTextOf, othersTitleOf, setUpOf, summaryOf } from './describe';
import { cubeOf } from './lastLayer';

const named = (name: string) => ALGORITHMS.find((algorithm) => algorithm.name === name)!;

/** A solved cube, held as the cases are. */
const SOLVED = {
  U: 'YYYYYYYYY',
  F: 'GGGGGGGGG',
  R: 'OOOOOOOOO',
  B: 'BBBBBBBBB',
  L: 'RRRRRRRRR',
  D: 'WWWWWWWWW',
};

describe('summaryOf', () => {
  it.each([
    ['Ua', 'Three edges go round'],
    ['H', 'Two pairs of edges swap'],
    ['Aa', 'Three corners go round'],
    ['E', 'Two pairs of corners swap'],
    ['T', 'Two corners and two edges swap'],
    ['Gc', 'Three corners and three edges go round'],
    ['OLL 27', 'Also called Sune'],
    ['OLL 44', 'Group: P'],
    ['F2L 27', 'Group: Corner in its slot'],
  ])('says what %s is', (name, text) => {
    expect(summaryOf(named(name))).toBe(text);
  });
});

describe('learningTextOf', () => {
  it.each([
    ['T', 'Learn it in these four groups. Fourteen moves in all.'],
    ['Z', "Learn it in these three groups. Nine moves in all. Then U' brings the top into line."],
    [
      'Aa',
      'Learn it in these three groups. Nine moves in all. The x turns the whole cube the way R does.',
    ],
  ])('counts the groups and the moves of %s', (name, text) => {
    expect(learningTextOf(named(name))).toBe(text);
  });
});

describe('learningTextOf another algorithm', () => {
  it('explains the turn of the whole cube that it has', () => {
    expect(learningTextOf(named('E').ways[1]!)).toBe(
      "Learn it in these five groups. Nineteen moves in all. The y turns the whole cube the way U does. Then U' brings the top into line.",
    );
  });
});

describe('setUpOf', () => {
  it('uses the algorithm itself if it undoes itself', () => {
    expect(setUpOf(named('T'))).toEqual({
      text: 'Do the same fourteen moves on a solved cube. T undoes itself, so doing it twice brings you back.',
    });
  });

  it.each(ALGORITHMS)('brings $name onto a solved cube', (algorithm) => {
    const { moves = algorithm.moves } = setUpOf(algorithm);
    expect(cubeStateFromMoves(moves, SOLVED)).toEqual(cubeOf(algorithm, SOLVED));
  });
});

describe('othersTitleOf', () => {
  it('names what the other cases have in common', () => {
    expect(othersTitleOf(named('T'))).toBe('Others with two neighbouring corners');
    expect(othersTitleOf(named('OLL 9'))).toBe('Others in the group Fish');
    expect(othersTitleOf(named('F2L 37'))).toBe('Others in this group');
    for (const algorithm of ALGORITHMS) expect(othersTitleOf(algorithm)).not.toMatch(/undefined/);
  });
});
