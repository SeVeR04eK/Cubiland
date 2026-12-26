import { describe, expect, it } from 'vitest';

import { type Algorithm, cubeOf } from '@/features/algorithms';
import { type CubeState, cubeStateFromMoves } from '@/shared/lib/cubeState';

import { CASE_GROUPS, caseOf, caseOnCube, CASES, createQuestions } from './questions';

/** The same numbers in every run, and well spread. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}
const SEEDS = Array.from({ length: 40 }, (_, index) => index * 7_919 + 1);
const ids = (cases: readonly Algorithm[]) => cases.map(({ id }) => id);
const { PLL, OLL } = CASES;
const inGroups = (cases: readonly Algorithm[], groups: string[]) =>
  cases.filter(({ group }) => groups.includes(group));

describe('the cases', () => {
  it('are the 21 of PLL in the five groups of the design', () => {
    expect(PLL).toHaveLength(21);
    expect(CASE_GROUPS.PLL.map(({ label }) => label)).toEqual([
      'Edges only',
      'Corners only',
      'Two neighbouring corners',
      'Three corners',
      'Two opposite corners',
    ]);
  });

  it('are the 57 of OLL in the groups of the list of algorithms', () => {
    expect(OLL).toHaveLength(57);
    expect(CASE_GROUPS.OLL).toHaveLength(15);
    expect(CASE_GROUPS.OLL[1]).toEqual({ name: 'Cross', label: 'Cross' });
  });
});

describe('createQuestions', () => {
  it('asks ten times, for every chosen case before one comes again', () => {
    const cases = PLL.slice(0, 7);
    for (const seed of SEEDS) {
      const asked = createQuestions(cases, seeded(seed)).map(({ right }) => right.id);
      expect(asked).toHaveLength(10);
      expect(new Set(asked.slice(0, 7))).toEqual(new Set(ids(cases)));
      asked.forEach((id, index) => expect(id).not.toBe(asked[index + 1]));
    }
  });

  it('does not ask for one of three cases twice in a row, but may for one of two', () => {
    const repeats = (count: number) =>
      SEEDS.some((seed) => {
        const asked = createQuestions(PLL.slice(0, count), seeded(seed));
        return asked.some(({ right }, index) => right === asked[index + 1]?.right);
      });
    expect(repeats(3)).toBe(false);
    expect(repeats(2)).toBe(true);
  });

  it('can ask for a single case', () => {
    const asked = createQuestions([caseOf('pll-f')!], seeded(1));
    expect(new Set(ids(asked.map(({ right }) => right)))).toEqual(new Set(['pll-f']));
    expect(asked).toHaveLength(10);
  });

  it.each([
    { set: 'PLL', cases: PLL },
    { set: 'OLL', cases: OLL },
  ])('offers four different names of $set, with the right one at any place', ({ set, cases }) => {
    const places = new Set<number>();
    for (const seed of SEEDS) {
      for (const { right, answers } of createQuestions(cases, seeded(seed))) {
        expect(new Set(ids(answers)).size).toBe(4);
        expect(answers.every((answer) => answer.set === set)).toBe(true);
        expect(answers).toContain(right);
        places.add(answers.indexOf(right));
      }
    }
    expect([...places].sort()).toEqual([0, 1, 2, 3]);
  });

  it('offers two names that look alike and one from the other chosen cases', () => {
    const cases = inGroups(PLL, ['Edges only', 'Corners only']);
    for (const { right, answers } of createQuestions(cases, seeded(3))) {
      const wrong = answers.filter((answer) => answer !== right);
      expect(wrong.filter(({ group }) => group === right.group)).toHaveLength(2);
      expect(cases).toEqual(expect.arrayContaining(wrong));
    }
  });

  it('offers only names of the group if just one is chosen', () => {
    const cases = inGroups(OLL, ['Cross']);
    for (const { answers } of createQuestions(cases, seeded(3))) {
      expect(cases).toEqual(expect.arrayContaining(answers));
    }
  });

  it('offers the only other name of a small group, and the rest from the chosen cases', () => {
    const cases = inGroups(OLL, ['T', 'C']);
    for (const { right, answers } of createQuestions(cases, seeded(3))) {
      expect(new Set(answers)).toEqual(new Set(cases));
      expect(answers).toContain(right);
    }
  });

  it('shows the yellow of an OLL case with any case of PLL below it', () => {
    const sune = caseOf('oll-27')!;
    const cubes = SEEDS.flatMap((seed) => createQuestions([sune], seeded(seed)));
    const yellow = ({ cube }: { cube: CubeState }) =>
      Object.values(cube).join('').replace(/[^Y]/g, '-');
    // Four ways to turn the top, and far more ways to colour the rest.
    expect(new Set(cubes.map(yellow)).size).toBe(4);
    expect(new Set(cubes.map(({ cube }) => JSON.stringify(cube))).size).toBeGreaterThan(200);
  });

  it('shows the same case in many ways', () => {
    const cubes = SEEDS.flatMap((seed) => createQuestions([caseOf('pll-t')!], seeded(seed)));
    expect(new Set(cubes.map(({ cube }) => JSON.stringify(cube))).size).toBe(16);
  });
});

describe('caseOnCube', () => {
  it('leaves a cube that the moves of the case solve', () => {
    for (const algorithm of PLL) {
      const { moves, lastTurn = '' } = algorithm;
      for (const front of [0, 1, 2, 3]) {
        const solved = cubeStateFromMoves(`${moves} ${lastTurn}`, caseOnCube(algorithm, 0, front));
        for (const face of Object.values(solved)) {
          expect(new Set(face).size, `${algorithm.name} from side ${front}`).toBe(1);
        }
      }
    }
  });

  it('leaves a cube that the moves of an OLL case turn into the given one', () => {
    const after = cubeOf(caseOf('pll-t')!);
    for (const algorithm of OLL) {
      const { moves, lastTurn = '' } = algorithm;
      const cube = caseOnCube(algorithm, 0, 0, after);
      expect(cubeStateFromMoves(`${moves} ${lastTurn}`, cube), algorithm.name).toEqual(after);
    }
  });

  it('turns only the top layer', () => {
    const t = caseOf('pll-t')!;
    const turned = caseOnCube(t, 1, 0);
    expect(cubeStateFromMoves("U'", turned)).toEqual(cubeOf(t));
  });
});
