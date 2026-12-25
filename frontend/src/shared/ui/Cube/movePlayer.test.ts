import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cubeStateFromMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';
import type { CubePose } from '@/shared/ui';

import { createMovePlayer, type PlayerMove, restProgress } from './movePlayer';

/** Four moves, each of which begins where the one before it ends. */
const SEQUENCE: PlayerMove[] = ['R', 'U', "R'", "U'"].map((move, index, all) => ({
  state: index ? cubeStateFromMoves(all.slice(0, index).join(' ')) : SOLVED_CUBE,
  move,
}));
/** Moves that are explained one by one, on the same cube. */
const SINGLE: PlayerMove[] = ['R', 'L', 'U2'].map((move) => ({ state: SOLVED_CUBE, move }));

function setup(moves: PlayerMove[], begin?: number) {
  const poses: CubePose[] = [];
  const onSelect = vi.fn<(index: number) => void>();
  const onPlaying = vi.fn<(playing: boolean) => void>();
  const player = createMovePlayer(moves, {
    show: (pose) => poses.push(pose),
    onSelect,
    onPlaying,
    begin,
  });
  /** Where the cube stands in the sequence: 1.5 is the middle of the second move. */
  const places = () =>
    poses.map(({ move, state, progress = 0 }) => {
      const same = JSON.stringify(state);
      const index = moves.findIndex(
        (item) => (!move || item.move === move) && JSON.stringify(item.state) === same,
      );
      return (index < 0 ? moves.length : index) + progress;
    });
  const largestStep = () => {
    const all = places();
    return Math.max(...all.slice(1).map((place, index) => Math.abs(place - all[index]!)));
  };
  return { player, poses, places, largestStep, onSelect, onPlaying };
}

describe('createMovePlayer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('plays every move in order and stops at the end', () => {
    const { player, poses, onSelect, onPlaying } = setup(SEQUENCE);

    player.play();
    vi.advanceTimersByTime(6000);

    expect(onSelect.mock.calls).toEqual([[1], [2], [3]]);
    expect(onPlaying.mock.calls).toEqual([[true], [false]]);
    expect(poses.at(-1)).toEqual({ state: cubeStateFromMoves("R U R' U'") });
  });

  it('begins with a cube that nothing has turned, if it is asked to', () => {
    const { player, places, largestStep } = setup(SEQUENCE, 0);

    player.play();
    vi.advanceTimersByTime(6000);

    expect(places()[0]).toBeLessThan(0.1);
    expect(places().at(-1)).toBe(4);
    expect(largestStep()).toBeLessThan(0.2);
  });

  it('goes on where it was paused', () => {
    const { player, places, onPlaying } = setup(SEQUENCE);

    player.play();
    vi.advanceTimersByTime(1300);
    player.pause();
    const stopped = places().at(-1)!;
    const count = places().length;
    vi.advanceTimersByTime(1000);
    expect(places()).toHaveLength(count);
    expect(onPlaying).toHaveBeenLastCalledWith(false);

    player.play();
    vi.advanceTimersByTime(20);
    expect(places()[count]).toBeCloseTo(stopped, 5);
  });

  it('never jumps when the reader changes their mind in the middle of a turn', () => {
    const { player, places, largestStep, onSelect } = setup(SEQUENCE);

    player.play();
    vi.advanceTimersByTime(400);
    player.next();
    vi.advanceTimersByTime(100);
    player.previous();
    vi.advanceTimersByTime(100);
    player.next();
    vi.advanceTimersByTime(100);
    player.next();
    vi.advanceTimersByTime(1000);

    expect(largestStep()).toBeLessThan(0.35);
    expect(onSelect).toHaveBeenLastCalledWith(2);
    expect(places().at(-1)).toBeCloseTo(2 + restProgress("R'"), 5);
  });

  it('takes a move back before the next one that begins with the same cube', () => {
    const { player, poses } = setup(SINGLE);

    player.next();
    vi.advanceTimersByTime(1000);

    const order = poses.map(({ move }) => move);
    expect(order.lastIndexOf('R')).toBeLessThan(order.indexOf('L'));
    expect(poses.at(-1)).toMatchObject({ move: 'L', progress: restProgress('L') });
  });

  it('goes on taking a move back when it was paused on the way', () => {
    const { player, poses, onSelect } = setup(SINGLE);
    const progress = () => poses.at(-1)!.progress ?? 0;

    player.play();
    // Until the first move has been made and is on its way back.
    vi.advanceTimersByTime(700);
    while (poses.at(-2)?.progress === undefined || progress() >= (poses.at(-2)?.progress ?? 0)) {
      vi.advanceTimersByTime(16);
    }
    vi.advanceTimersByTime(48);
    player.pause();
    const stopped = progress();
    const before = poses.length;
    player.play();
    vi.advanceTimersByTime(200);

    const back = poses.slice(before).map((pose) => pose.progress ?? 0);
    expect(stopped).toBeGreaterThan(0);
    expect(back.every((value, index) => value <= (back[index - 1] ?? stopped))).toBe(true);
    vi.advanceTimersByTime(6000);
    expect(onSelect.mock.calls).toEqual([[1], [2]]);
  });

  it('finishes the last move, and begins again after that', () => {
    const { player, poses, onSelect } = setup(SINGLE);

    player.select(2);
    vi.advanceTimersByTime(500);
    player.next();
    vi.advanceTimersByTime(500);
    expect(poses.at(-1)).toEqual({ state: cubeStateFromMoves('U2') });

    const count = poses.length;
    player.play();
    vi.advanceTimersByTime(20);
    expect(onSelect).toHaveBeenLastCalledWith(0);
    expect(poses[count]).toEqual({ state: SOLVED_CUBE, move: 'R', progress: 0 });
  });

  it('turns nothing for readers who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { player, poses, onSelect, onPlaying } = setup(SEQUENCE);

    player.next();
    expect(poses).toEqual([{ ...SEQUENCE[1], progress: restProgress('U') }]);

    player.select(0);
    player.play();
    vi.advanceTimersByTime(8000);
    expect(onSelect).toHaveBeenLastCalledWith(3);
    expect(onPlaying).toHaveBeenLastCalledWith(false);
    const shown = new Set(poses.map(({ move, progress }) => move && progress));
    expect([...shown]).toEqual([restProgress('U'), undefined]);
  });

  it('shows nothing more once it is stopped', () => {
    const { player, poses } = setup(SEQUENCE);

    player.play();
    vi.advanceTimersByTime(200);
    player.stop();
    const count = poses.length;
    vi.advanceTimersByTime(2000);

    expect(poses).toHaveLength(count);
  });
});
