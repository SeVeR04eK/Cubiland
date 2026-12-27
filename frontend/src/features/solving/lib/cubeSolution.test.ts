import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves, invertMoves, splitMoves } from '@/shared/lib/cubeState';

import { isSolved, solutionOf } from './cubeSolution';

/** One turn every 100 ms, half turns as two. */
const turnsOf = (moves: string) =>
  splitMoves(moves)
    .flatMap((move) => (move.endsWith('2') ? [move.slice(0, -1), move.slice(0, -1)] : [move]))
    .map((move, index) => ({ move, at: index * 100 }));

const CROSS = "F R' D2";
const PAIRS = "U R U' R' L' U' L";
const OLL = "F R U R' U' F'";
const PLL = "R U R' U' R' F R2 U' R' U' R U R' F'";

/** What such a solve needs as its scramble. Everything but the cross is on the yellow side. */
const scrambleFor = (...steps: string[]) => invertMoves(steps.join(' '));

describe('solutionOf', () => {
  it('writes the turns in one line when only the solve is timed', () => {
    const turns = turnsOf("R U2 R'");
    expect(solutionOf("R U2 R'", turns, 1)).toEqual({ stepEnds: [], text: "R U2 R'" });
  });

  it('finds the steps of the solve and names them', () => {
    const turns = turnsOf([CROSS, PAIRS, OLL, PLL].join(' '));
    const { stepEnds, text } = solutionOf(scrambleFor(CROSS, PAIRS, OLL, PLL), turns, 4);

    // Counted from the first turn, which is at 0.
    expect(stepEnds).toEqual([300, 1_000, 1_600]);
    expect(text).toBe(
      [`${CROSS} // Cross`, `${PAIRS} // F2L`, `${OLL} // OLL`, `${PLL} // PLL`].join('\n'),
    );
  });

  it('takes the last layer as one step if the timer does', () => {
    const turns = turnsOf([CROSS, PAIRS, OLL, PLL].join(' '));
    const { stepEnds, text } = solutionOf(scrambleFor(CROSS, PAIRS, OLL, PLL), turns, 3);

    expect(stepEnds).toEqual([300, 1_000]);
    expect(text.split('\n').at(-1)).toBe(`${OLL} ${PLL} // Last layer`);
  });

  it('leaves out a step that was done by luck, but not its time', () => {
    const turns = turnsOf([CROSS, PAIRS, PLL].join(' '));
    const { stepEnds, text } = solutionOf(scrambleFor(CROSS, PAIRS, PLL), turns, 4);

    expect(stepEnds).toEqual([300, 1_000, 1_000]);
    expect(text).not.toContain('OLL');
  });

  it('has steps that end in order for any way to solve it', () => {
    const scramble = "D2 F' U2 L B2 R' U F2 D L2 B' R2 U' F";
    const { stepEnds } = solutionOf(scramble, turnsOf(invertMoves(scramble)), 4);
    expect(stepEnds).toEqual(stepEnds.toSorted((a, b) => a - b));
    expect(stepEnds).toHaveLength(3);
  });
});

describe('isSolved', () => {
  it('needs every face in one colour', () => {
    expect(isSolved(cubeStateFromMoves("R R'"))).toBe(true);
    expect(isSolved(cubeStateFromMoves('R'))).toBe(false);
  });
});
