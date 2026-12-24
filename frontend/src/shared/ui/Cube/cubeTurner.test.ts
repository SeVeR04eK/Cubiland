import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cubeStateFromMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';

import { createCubeTurner, type CubePose } from './cubeTurner';

function setup(initial: CubePose = { state: SOLVED_CUBE }, quarterTurn?: () => number | undefined) {
  const draw = vi.fn<(pose: CubePose) => void>();
  const onMove = vi.fn();
  const onRest = vi.fn();
  const turner = createCubeTurner(initial, { draw, onMove, onRest, quarterTurn });
  const progress = () => draw.mock.calls.map(([pose]) => pose.progress ?? 0);
  return { turner, draw, onMove, onRest, progress, last: () => draw.mock.lastCall?.[0] };
}

/** Goes on until the cube is at rest and returns how long that took. */
function rest(onRest: () => void) {
  const start = performance.now();
  while (vi.mocked(onRest).mock.calls.length === 0) vi.advanceTimersToNextFrame();
  return performance.now() - start;
}

describe('createCubeTurner', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('makes the moves one after another and ends in their state', () => {
    const { turner, onMove, onRest, last } = setup();

    turner.turn("R U R' U'");
    rest(onRest);

    expect(onMove.mock.calls.flat()).toEqual(['R', 'U', "R'", "U'"]);
    expect(last()).toEqual({ state: cubeStateFromMoves("R U R' U'") });
  });

  it.each([
    ['R', 'R'],
    ['Rw', 'r'],
  ])('goes on from a layer in the middle of %s when it turns %s', (move, turn) => {
    const { turner, onRest, progress } = setup({ state: SOLVED_CUBE, move, progress: 0.4 });

    turner.turn(turn);
    vi.advanceTimersToNextFrame();

    expect(progress()[0]).toBeCloseTo(0.4, 2);
    rest(onRest);
  });

  it('hurries when another move comes, without a jump and without losing a move', () => {
    const calm = setup();
    calm.turner.turn('R U');
    const calmTime = rest(calm.onRest);

    const { turner, onRest, progress, last } = setup();
    turner.turn('R');
    vi.advanceTimersByTime(150);
    turner.turn('U');
    const hurriedTime = 150 + rest(onRest);

    expect(hurriedTime).toBeLessThan(calmTime - 50);
    expect(last()?.state).toEqual(cubeStateFromMoves('R U'));
    const steps = progress().map((value, index, all) => value - (all[index - 1] ?? 0));
    // A layer never springs back, except to begin the next move.
    expect(steps.filter((step) => step < 0)).toHaveLength(2);
    expect(Math.max(...steps)).toBeLessThan(0.35);
  });

  it.each([
    ['faster', undefined, 130],
    ['slower', 130, undefined],
  ])('does not jump when the turns become %s during a move', (_, before, after) => {
    let quarterTurn: number | undefined = before;
    const { turner, onRest, progress } = setup(undefined, () => quarterTurn);

    turner.turn('R');
    for (let frame = 0; frame < 5; frame += 1) vi.advanceTimersToNextFrame();
    quarterTurn = after;
    vi.advanceTimersToNextFrame();

    const [from, to] = progress().slice(-2) as [number, number];
    expect(to).toBeGreaterThan(from);
    expect(to - from).toBeLessThan(0.25);
    rest(onRest);
  });

  it('forgets the moves that were left when it shows another pose', () => {
    const { turner, draw, last } = setup();

    turner.turn('R U F');
    vi.advanceTimersByTime(100);
    turner.show({ state: SOLVED_CUBE });
    draw.mockClear();
    vi.advanceTimersByTime(2000);

    expect(draw).not.toHaveBeenCalled();
    expect(last()).toBeUndefined();
  });

  it('does not turn with Reduced Motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { turner, draw, onRest, last } = setup();

    turner.turn("R U'");

    expect(draw).toHaveBeenCalledTimes(2);
    expect(onRest).toHaveBeenCalledOnce();
    expect(last()).toEqual({ state: cubeStateFromMoves("R U'") });
  });

  it('finishes the moves that are left when Reduced Motion is turned on', () => {
    const { turner, onMove, onRest, last } = setup();

    turner.turn('R U');
    vi.advanceTimersByTime(100);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    turner.turn('F');
    vi.advanceTimersByTime(2000);

    expect(last()).toEqual({ state: cubeStateFromMoves('R U F') });
    expect(onMove.mock.calls.flat()).toEqual(['R', 'U', 'F']);
    expect(onRest).toHaveBeenCalledOnce();
  });
});
