import { describe, expect, it } from 'vitest';

import { cubeStateFromMoves } from '@/shared/lib/cubeState';

import { followScramble, joinTurns, type ScrambleProgress } from './scrambleProgress';

/** Turns the cube one move after the other, as a connected one reports them. */
function turn(scramble: string, turns: string, start = ''): ScrambleProgress {
  const progress = followScramble(scramble);
  let cube = cubeStateFromMoves(start);
  let current = progress(cube);
  for (const move of turns.split(' ').filter(Boolean)) {
    cube = cubeStateFromMoves(move, cube);
    current = progress(cube, current, move);
  }
  return current;
}

const onTheWay = (done: number) => ({ done, isScrambled: false, wayBack: [] });

describe('followScramble', () => {
  it('counts the moves that are done', () => {
    expect(turn("R U F'", '')).toEqual(onTheWay(0));
    expect(turn("R U F'", 'R U')).toEqual(onTheWay(2));
    expect(turn("R U F'", "R U F'")).toEqual({ done: 3, isScrambled: true, wayBack: [] });
  });

  it('knows a half turn in both directions and in its middle', () => {
    expect(turn('R U2 F', 'R U')).toEqual(onTheWay(1));
    expect(turn('R U2 F', "R U'")).toEqual(onTheWay(1));
    expect(turn('R U2 F', "R U' U'")).toEqual(onTheWay(2));
  });

  it('takes the turns of opposite faces in any order', () => {
    expect(turn('R L U', 'L R')).toEqual(onTheWay(2));
  });

  it('shows the way back after a wrong turn', () => {
    expect(turn('R U F', 'R D')).toEqual({ done: 1, isScrambled: false, wayBack: ["D'"] });
    expect(turn('R U F', 'R D D B').wayBack).toEqual(["B'", 'D2']);
    expect(turn('R U F', "R D D B B'").wayBack).toEqual(['D2']);
    expect(turn('R U F', "R D D B B' D2")).toEqual(onTheWay(1));
  });

  it('does not know the way from a cube that was not solved, or after many wrong turns', () => {
    expect(turn('R U F', '', 'F D').wayBack).toBeNull();
    expect(turn('R U F', 'B', 'F D').wayBack).toBeNull();
    expect(turn('R U F', 'D B D B D B D B D').wayBack).toBeNull();
    // Whoever solves it begins again.
    expect(turn('R U F', "D' F' R", 'F D')).toEqual(onTheWay(1));
  });
});

describe('joinTurns', () => {
  it('writes turns of one face as one', () => {
    expect(joinTurns(['R', 'R', 'U', "U'", 'F', 'F', 'F'])).toEqual(['R2', "F'"]);
    expect(joinTurns(['R', 'U', "U'", 'R2'])).toEqual(["R'"]);
  });
});
