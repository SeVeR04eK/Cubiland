import { describe, expect, it } from 'vitest';

import { type Algorithm, cubeOf } from '@/features/algorithms';
import { cubeStateFromMoves } from '@/shared/lib/cubeState';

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

describe('the cases', () => {
  it('are the 21 of PLL in the five groups of the design', () => {
    expect(CASES).toHaveLength(21);
    expect(CASE_GROUPS.map(({ label }) => label)).toEqual([
      'Edges only',
      'Corners only',
      'Two neighbouring corners',
      'Three corners',
      'Two opposite corners',
    ]);
  });
});

describe('createQuestions', () => {
  it('asks ten times, for every chosen case before one comes again', () => {
    const cases = CASES.slice(0, 7);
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
        const asked = createQuestions(CASES.slice(0, count), seeded(seed));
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

  it('offers four different names, with the right one at any place', () => {
    const places = new Set<number>();
    for (const seed of SEEDS) {
      for (const { right, answers } of createQuestions(CASES, seeded(seed))) {
        expect(new Set(ids(answers)).size).toBe(4);
        expect(answers).toContain(right);
        places.add(answers.indexOf(right));
      }
    }
    expect([...places].sort()).toEqual([0, 1, 2, 3]);
  });

  it('offers two names that look alike and one from the other chosen cases', () => {
    const cases = CASES.filter(({ group }) => ['Edges only', 'Corners only'].includes(group));
    for (const { right, answers } of createQuestions(cases, seeded(3))) {
      const wrong = answers.filter((answer) => answer !== right);
      expect(wrong.filter(({ group }) => group === right.group)).toHaveLength(2);
      expect(cases).toEqual(expect.arrayContaining(wrong));
    }
  });

  it('shows the same case in many ways', () => {
    const cubes = SEEDS.flatMap((seed) => createQuestions([caseOf('pll-t')!], seeded(seed)));
    expect(new Set(cubes.map(({ cube }) => JSON.stringify(cube))).size).toBe(16);
  });
});

describe('caseOnCube', () => {
  it('leaves a cube that the moves of the case solve', () => {
    for (const algorithm of CASES) {
      const { moves, lastTurn = '' } = algorithm;
      for (const front of [0, 1, 2, 3]) {
        const solved = cubeStateFromMoves(`${moves} ${lastTurn}`, caseOnCube(algorithm, 0, front));
        for (const face of Object.values(solved)) {
          expect(new Set(face).size, `${algorithm.name} from side ${front}`).toBe(1);
        }
      }
    }
  });

  it('turns only the top layer', () => {
    const t = caseOf('pll-t')!;
    const turned = caseOnCube(t, 1, 0);
    expect(cubeStateFromMoves("U'", turned)).toEqual(cubeOf(t));
  });
});
