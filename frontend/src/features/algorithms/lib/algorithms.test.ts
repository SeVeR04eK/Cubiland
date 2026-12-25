import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves, invertMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';

import { type Algorithm, ALGORITHMS, groupsOf } from './algorithms';
import { lastLayerOf } from './lastLayer';

const isOll = ({ set }: Algorithm) => set === 'OLL';
/** The corners of the top are the even places, without the middle. */
const isCorner = (place: number) => place % 2 === 0;

describe('ALGORITHMS', () => {
  it('has every case of the last layer once', () => {
    const numbers = ALGORITHMS.filter(isOll).map(({ name }) => Number(name.slice(4)));

    expect(numbers.toSorted((a, b) => a - b)).toEqual(Array.from({ length: 57 }, (_, i) => i + 1));
    expect(ALGORITHMS).toHaveLength(78);
    expect(new Set(ALGORITHMS.map(({ id }) => id)).size).toBe(78);
    expect(new Set(ALGORITHMS.map(({ name }) => name)).size).toBe(78);
    expect(new Set(ALGORITHMS.map((each) => JSON.stringify(lastLayerOf(each)))).size).toBe(78);
  });

  it.each(ALGORITHMS)('$name changes only the last layer', ({ moves }) => {
    const { D, ...sides } = cubeStateFromMoves(invertMoves(moves));

    expect(D).toBe(SOLVED_CUBE.D);
    for (const face of ['F', 'R', 'B', 'L'] as const) {
      expect(sides[face].slice(3)).toBe(SOLVED_CUBE[face].slice(3));
    }
  });

  it('has a yellow top only in the cases that move pieces', () => {
    for (const algorithm of ALGORITHMS) {
      const { top, arrows } = lastLayerOf(algorithm);
      expect(top === 'YYYYYYYYY').toBe(!isOll(algorithm));
      expect(arrows.length > 0).toBe(!isOll(algorithm));
    }
  });

  it('has an address for each case', () => {
    expect(ALGORITHMS.find(({ name }) => name === 'Ja')?.id).toBe('pll-ja');
    expect(ALGORITHMS.find(({ nickname }) => nickname === 'Sune')?.id).toBe('oll-27');
  });

  it.each([
    // The group, how many corners and edges move, and whether two corners share a side.
    ['Edges only', 0, [2, 3, 4], undefined],
    ['Corners only', [3, 4], 0, undefined],
    ['Two neighbouring corners, two edges', 2, 2, true],
    ['Three corners, three edges', 3, 3, undefined],
    ['Two opposite corners, two edges', 2, 2, false],
  ])('has the right cases under "%s"', (group, corners, edges, areNeighbours) => {
    const cases = ALGORITHMS.filter((algorithm) => algorithm.group === group);

    expect(cases.length).toBeGreaterThan(2);
    for (const algorithm of cases) {
      const moved = [
        ...new Set(lastLayerOf(algorithm).arrows.flatMap(({ from, to }) => [from, to])),
      ];
      const movedCorners = moved.filter(isCorner);
      expect([corners].flat()).toContain(movedCorners.length);
      expect([edges].flat()).toContain(moved.length - movedCorners.length);
      if (areNeighbours !== undefined) {
        // Opposite corners are 0 and 8, or 2 and 6.
        expect(movedCorners[0]! + movedCorners[1]! !== 8).toBe(areNeighbours);
      }
    }
  });

  it('sorts the cases of OLL by the yellow that is already up', () => {
    for (const algorithm of ALGORITHMS.filter(isOll)) {
      const up = [...lastLayerOf(algorithm).top].flatMap((color, place) =>
        color === 'Y' && place !== 4 ? [place] : [],
      );
      const { group } = algorithm;
      const edges = group === 'Dot' ? 0 : group === 'Cross' ? 4 : 2;
      expect(up.filter((place) => !isCorner(place))).toHaveLength(edges);
      if (group === 'Corners solved') expect(up.filter(isCorner)).toHaveLength(4);
    }
  });
});

describe('groupsOf', () => {
  it('keeps the order of the cases and leaves out empty groups', () => {
    const cases = ALGORITHMS.filter(({ name }) => ['Z', 'Ua', 'OLL 45'].includes(name));

    expect(
      groupsOf(cases).map(({ name, algorithms }) => [name, algorithms.map((each) => each.name)]),
    ).toEqual([
      ['Edges only', ['Ua', 'Z']],
      ['T', ['OLL 45']],
    ]);
  });
});
