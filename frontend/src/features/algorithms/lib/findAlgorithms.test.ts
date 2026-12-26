import { describe, expect, it } from 'vitest';

import { ALGORITHMS } from './algorithms';
import { findAlgorithms } from './findAlgorithms';

const names = (query: string) => findAlgorithms(query).map(({ name }) => name);

describe('findAlgorithms', () => {
  it('finds every case without a question', () => {
    expect(findAlgorithms('')).toBe(ALGORITHMS);
    expect(findAlgorithms('  ')).toBe(ALGORITHMS);
  });

  it.each([
    ['Ga', ['Ga']],
    ['ga', ['Ga']],
    ['J', ['Ja', 'Jb']],
    // A shape of OLL has the same name as a case of PLL.
    ['T', ['T', 'OLL 33', 'OLL 45']],
    ['T perm', ['T']],
    ['tperm', ['T']],
    ['j-perm', ['Ja', 'Jb']],
    ['PLL T', ['T']],
    ['27', ['OLL 27', 'F2L 27']],
    ['F2L 4', ['F2L 4']],
    ['f2l4', ['F2L 4']],
    ['OLL 2', ['OLL 2']],
    ['oll27', ['OLL 27']],
    ['Sune', ['OLL 26', 'OLL 27']],
    ['antisune', ['OLL 26']],
    ['anti sune', ['OLL 26']],
    ['chame', ['OLL 24']],
    ['big', ['OLL 39', 'OLL 40']],
  ])('finds "%s" by its name', (query, expected) => {
    expect(names(query)).toEqual(expected);
  });

  it('finds a whole set by its name', () => {
    expect(names('PLL')).toHaveLength(21);
    expect(names('perm')).toHaveLength(21);
    expect(names('oll')).toHaveLength(57);
  });

  it.each([
    ["R U R' U' R' F R2"],
    ["RUR'U'R'FR2"],
    ['R U R’ U’ R’ F R2'],
    ["(R U R' U') (R' F R2"],
    ["r u r' u' r' f r2"],
    ["R U R' U' R' F R2'"],
  ])('finds the moves "%s"', (query) => {
    expect(names(query)).toEqual(['T', 'F', 'Jb', 'Na', 'OLL 9']);
  });

  it('takes "F2" for the move and "F2L" for the set', () => {
    const withMove = ALGORITHMS.filter(({ moves }) => moves.split(' ').includes('F2'));
    expect(names('F2')).toEqual(withMove.map(({ name }) => name));
    expect(names('f2l')).toHaveLength(41);
  });

  it('finds moves whose last one is not complete yet', () => {
    expect(names('R U R')).toEqual(expect.arrayContaining(['T', 'OLL 27', 'OLL 33']));
    expect(names("U' R' U' R U R' F")).toContain('T');
  });

  it('finds the moves of any algorithm of a case', () => {
    expect(names("R2 U R2 U' R2 U' D")).toEqual(['T']);
  });

  it('tells a wide move from a turn of one layer', () => {
    const wide = names("r U R' U'");

    expect(wide).toEqual(expect.arrayContaining(['OLL 24', 'OLL 28']));
    expect(wide).not.toContain('T');
    expect(names("Rw U R' U'")).toEqual(wide);
  });

  it.each(['Q perm', 'nothing', 'R U Q', 'OLL 58', '2 perm', "'"])(
    'finds nothing for "%s"',
    (query) => {
      expect(names(query)).toEqual([]);
    },
  );
});
