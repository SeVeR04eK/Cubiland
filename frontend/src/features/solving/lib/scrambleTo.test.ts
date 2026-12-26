import { Alg } from 'cubing/alg';
import { cube3x3x3 } from 'cubing/puzzles';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type CubeToScramble, scrambleTo } from './scrambleTo';

// jsdom has no web workers, so the search itself is checked in a browser.
const { solve } = vi.hoisted(() => ({ solve: vi.fn() }));
vi.mock('cubing/search', () => ({ experimentalSolve3x3x3IgnoringCenters: solve }));

const SCRAMBLE = "R2 F' D U2 L B2";

async function cubeAfter(moves: string): Promise<CubeToScramble> {
  const kpuzzle = await cube3x3x3.kpuzzle();
  const { CORNERS, EDGES } = kpuzzle.defaultPattern().applyAlg(moves).patternData;
  const piecesOf = ({ pieces, orientation }: typeof CORNERS & object) => ({ pieces, orientation });
  return { corners: piecesOf(CORNERS!), edges: piecesOf(EDGES!) };
}

describe('scrambleTo', () => {
  beforeEach(() => {
    solve.mockReset();
    solve.mockImplementation(async () => new Alg(SCRAMBLE).invert());
  });

  it('gives the moves that lead from a solved cube to this one', async () => {
    const cube = await cubeAfter(SCRAMBLE);

    await expect(scrambleTo(cube)).resolves.toBe(SCRAMBLE);

    // What is searched is the state itself.
    const kpuzzle = await cube3x3x3.kpuzzle();
    const searched = solve.mock.calls[0]![0];
    expect(searched.isIdentical(kpuzzle.defaultPattern().applyAlg(SCRAMBLE))).toBe(true);
  });

  it('rejects when the search fails', async () => {
    solve.mockRejectedValue(new Error('No worker'));

    await expect(scrambleTo(await cubeAfter('R'))).rejects.toThrow('No worker');
  });
});
