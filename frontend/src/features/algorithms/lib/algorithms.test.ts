import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves, invertMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';

import { type Algorithm, ALGORITHMS, groupsOf, LAST_LAYER } from './algorithms';
import { lastLayerOf } from './lastLayer';
import { pairOf } from './pair';

const isOll = ({ set }: Algorithm) => set === 'OLL';
/** The corners of the top are the even places, without the middle. */
const isCorner = (place: number) => place % 2 === 0;

describe('LAST_LAYER', () => {
  it('has every case of the last layer once', () => {
    const numbers = LAST_LAYER.filter(isOll).map(({ name }) => Number(name.slice(4)));

    expect(numbers.toSorted((a, b) => a - b)).toEqual(Array.from({ length: 57 }, (_, i) => i + 1));
    expect(LAST_LAYER).toHaveLength(78);
    expect(new Set(LAST_LAYER.map((each) => JSON.stringify(lastLayerOf(each)))).size).toBe(78);
  });

  it.each(LAST_LAYER)('$name changes only the last layer', ({ moves }) => {
    const { D, ...sides } = cubeStateFromMoves(invertMoves(moves));

    expect(D).toBe(SOLVED_CUBE.D);
    for (const face of ['F', 'R', 'B', 'L'] as const) {
      expect(sides[face].slice(3)).toBe(SOLVED_CUBE[face].slice(3));
    }
  });

  it('has a yellow top only in the cases that move pieces', () => {
    for (const algorithm of LAST_LAYER) {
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

describe('ALGORITHMS', () => {
  const f2l = ALGORITHMS.filter(({ set }) => set === 'F2L');
  const inGroup = (group: string) => f2l.filter((algorithm) => algorithm.group === group);

  it('has an id and a name of its own for each case', () => {
    expect(ALGORITHMS).toHaveLength(119);
    expect(new Set(ALGORITHMS.map(({ id }) => id)).size).toBe(119);
    expect(new Set(ALGORITHMS.map(({ name }) => name)).size).toBe(119);
    expect(f2l.map(({ id }) => id)).toEqual(Array.from({ length: 41 }, (_, i) => `f2l-${i + 1}`));
  });

  it.each(f2l)('$name solves its pair and moves nothing else below the top', ({ moves }) => {
    const before = cubeStateFromMoves(invertMoves(moves));
    const changed = (['F', 'R', 'B', 'L', 'D'] as const).flatMap((face) =>
      [...before[face]].flatMap((color, place) => {
        const isTop = face !== 'D' && place < 3;
        return !isTop && color !== SOLVED_CUBE[face][place] ? [`${face}${place}`] : [];
      }),
    );

    // The stickers of the slot at the front right.
    const slot = ['F5', 'F8', 'R3', 'R6', 'D2'];
    expect(changed.length).toBeGreaterThan(0);
    expect(changed.filter((sticker) => !slot.includes(sticker))).toEqual([]);
  });

  it('has every way in which a pair can lie once', () => {
    // 3 turns of the corner in 2 places, 2 of the edge in 5, without the solved pair. A
    // corner in the slot does not tell the sides of the top apart, which leaves 41.
    expect(new Set(f2l.map((each) => JSON.stringify(pairOf(each)))).size).toBe(41);
    const inSlot = f2l.map(pairOf).filter((pair) => pair.isCornerInSlot && pair.edge !== 'slot');
    expect(new Set(inSlot.map(({ white, edgeColor }) => `${white} ${edgeColor}`)).size).toBe(6);
  });

  it('sorts the cases of F2L by where the two pieces are', () => {
    for (const each of inGroup('Corner in its slot')) {
      expect(pairOf(each)).toMatchObject({ isCornerInSlot: true });
      expect(pairOf(each).edge).not.toBe('slot');
    }
    for (const each of inGroup('Edge in its slot')) {
      expect(pairOf(each)).toMatchObject({ isCornerInSlot: false, edge: 'slot' });
    }
    for (const each of inGroup('Both in the slot')) {
      expect(pairOf(each)).toMatchObject({ isCornerInSlot: true, edge: 'slot' });
    }
    for (const each of inGroup('Both on top, white up')) {
      expect(pairOf(each)).toMatchObject({ isCornerInSlot: false, white: 'up' });
      expect(pairOf(each).edge).not.toBe('slot');
    }
    for (const each of [
      ...inGroup('Ready to go in'),
      ...inGroup('Both on top, white to the side'),
    ]) {
      expect(pairOf(each).isCornerInSlot).toBe(false);
      expect(pairOf(each).edge).not.toBe('slot');
      expect(['front', 'right']).toContain(pairOf(each).white);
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
