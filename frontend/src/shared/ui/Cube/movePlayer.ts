import { type CubeState, cubeStateFromMoves, parseMove } from '@/shared/lib/cubeState';
import { prefersReducedMotion } from '@/shared/lib/prefersReducedMotion';

import type { CubePose } from './cubeTurner';

/** A selected move stands this many degrees into its turn, so that it can be seen. */
const REST_ANGLE = 34;
/** Milliseconds for a quarter turn that the reader wants to follow. */
const TURN = 620;
/** How long the cube stands still before the next move. */
export const HOLD = 320;
/** How long a move stands still where nothing turns. */
const STILL = 1200;
/** From one selected move to another. */
const WALK = 280;

export interface PlayerMove {
  /** The cube before the move. */
  state: CubeState;
  move: string;
}

export interface MovePlayerOptions {
  /** Shows the pose. It runs once per frame, so keep it cheap. */
  show: (pose: CubePose) => void;
  /** Called when another move is selected. */
  onSelect: (index: number) => void;
  onPlaying: (playing: boolean) => void;
  /**
   * How far the first move has come when the cube is first shown, 0 to 1. By
   * default that move is selected; 0 is for a cube that nothing has turned yet.
   */
  begin?: number;
}

export interface MovePlayer {
  /** Goes on where it was stopped; otherwise it begins with the first move. */
  play: () => void;
  pause: () => void;
  select: (index: number) => void;
  next: () => void;
  previous: () => void;
  /** Stands still for good, for when the cube leaves the page. */
  stop: () => void;
}

/** A part of one move, from and to a progress between 0 and 1. */
interface Span {
  index: number;
  from: number;
  to: number;
}

/** A movement without a stop in it, after a wait at its beginning. */
interface Glide {
  spans: Span[];
  wait: number;
  duration: number;
  ease: (time: number) => number;
}

const quarters = (move: string) => Math.abs(parseMove(move).quarters);

/** How far a selected move has come. */
export const restProgress = (move: string) => REST_ANGLE / (90 * quarters(move));

/** Milliseconds for a move that the reader wants to follow. */
export const turnTime = (move: string) => TURN * (quarters(move) === 2 ? 1.5 : 1);

const easeOut = (time: number) => 1 - (1 - time) ** 3;
/** How far a move has come after this share of its time. */
export const easeInOut = (time: number) =>
  time < 0.5 ? 4 * time ** 3 : 1 - (2 - 2 * time) ** 3 / 2;

const isSame = (state: CubeState, other: CubeState) =>
  JSON.stringify(state) === JSON.stringify(other);

/** The place on a glide after a share of its whole way. */
function along(spans: Span[], share: number): { index: number; progress: number } {
  let left = share * spans.reduce((sum, { from, to }) => sum + Math.abs(to - from), 0);
  for (const { index, from, to } of spans) {
    const length = Math.abs(to - from);
    if (left <= length) return { index, progress: from + Math.sign(to - from) * left };
    left -= length;
  }
  const last = spans.at(-1)!;
  return { index: last.index, progress: last.to };
}

/**
 * Plays a list of moves on a cube. Everything it does begins where the
 * cube stands at that moment, so the reader can change their mind in the
 * middle of a turn. With Reduced Motion it shows one move after the other
 * without turning.
 */
export function createMovePlayer(moves: PlayerMove[], options: MovePlayerOptions): MovePlayer {
  const { show, onSelect, onPlaying, begin } = options;
  const last = moves.length - 1;
  const at = (index: number) => moves[index]!;
  const rest = (index: number) => restProgress(at(index).move);

  let position = { index: 0, progress: begin ?? rest(0) };
  let selected = 0;
  let paused = false;
  /** The glide that is under way, or in which it was paused. */
  let active: Glide | undefined;
  let request: number | undefined;

  function place(index: number, progress: number) {
    position = { index, progress };
    const { state, move } = at(index);
    show(progress === 1 ? { state: cubeStateFromMoves(move, state) } : { state, move, progress });
  }

  function select(index: number) {
    selected = index;
    onSelect(index);
  }

  function halt() {
    if (request !== undefined) cancelAnimationFrame(request);
    request = undefined;
  }

  function run(glides: Glide[], onBegin?: (index: number) => void, onEnd?: () => void) {
    halt();
    let current = 0;
    let elapsed = 0;
    let before: number | undefined;

    function frame(now: number) {
      const glide = glides[current];
      if (!glide) {
        request = undefined;
        onEnd?.();
        return;
      }
      active = glide;
      const { spans, wait, duration, ease } = glide;
      if (elapsed === 0) {
        const { index, from } = spans[0]!;
        place(index, from);
        onBegin?.(index);
      }
      // A tab in the background gets no frames; do not jump when it returns.
      elapsed += Math.min(now - (before ?? now - 16), 50);
      before = now;
      if (elapsed > wait) {
        const { index, progress } = along(spans, ease(Math.min((elapsed - wait) / duration, 1)));
        place(index, progress);
      }
      if (elapsed >= wait + duration) {
        const { index, to } = spans.at(-1)!;
        place(index, to);
        current += 1;
        elapsed = 0;
      }
      request = requestAnimationFrame(frame);
    }
    request = requestAnimationFrame(frame);
  }

  /** The way from where the cube stands to a selected move, or none without a cut. */
  function way(index: number, progress: number): Span[] | undefined {
    const spans: Span[] = [];
    let from = position.progress;
    let here = position.index;
    while (here !== index) {
      const forward = index > here;
      const next = here + (forward ? 1 : -1);
      if (isSame(at(here).state, at(next).state)) {
        // Both moves begin with the same cube: take this one back first.
        spans.push({ index: here, from, to: 0 });
        from = 0;
      } else {
        const [earlier, later] = forward ? [here, next] : [next, here];
        const { state, move } = at(earlier);
        if (!isSame(cubeStateFromMoves(move, state), at(later).state)) return undefined;
        spans.push({ index: here, from, to: forward ? 1 : 0 });
        from = forward ? 0 : 1;
      }
      here = next;
    }
    spans.push({ index, from, to: progress });
    return spans;
  }

  function goTo(index: number, progress = rest(index), isNear = true) {
    paused = false;
    onPlaying(false);
    select(index);
    const spans = isNear && !prefersReducedMotion() ? way(index, progress) : undefined;
    if (spans) {
      run([{ spans, wait: 0, duration: WALK, ease: easeOut }]);
    } else {
      halt();
      place(index, progress);
    }
  }

  function play() {
    // Begins again, unless it was stopped in the middle or the first move is selected.
    const goesOn = paused || (selected === 0 && position.progress < 1);
    let first = goesOn ? position : { index: 0, progress: 0 };
    const isStill = prefersReducedMotion();
    const glides: Glide[] = [];

    // It was stopped while a move was taken back, so that comes first.
    const span = paused ? active?.spans[0] : undefined;
    if (span && span.to < span.from && !isStill) {
      const { index, progress } = position;
      glides.push({
        spans: [{ index, from: progress, to: 0 }],
        wait: 0,
        duration: Math.max(WALK * progress, 1),
        ease: easeInOut,
      });
      first = { index: index + 1, progress: 0 };
    }
    paused = false;

    for (let index = first.index; index <= last; index += 1) {
      const { move, state } = at(index);
      const from = index === first.index ? first.progress : 0;
      const wait = glides.length === 0 ? 0 : HOLD;
      if (isStill) {
        const still = [{ index, from: rest(index), to: rest(index) }];
        glides.push({ spans: still, wait: STILL, duration: 1, ease: easeOut });
        continue;
      }
      const duration = Math.max(turnTime(move) * (1 - from), 1);
      glides.push({ spans: [{ index, from, to: 1 }], wait, duration, ease: easeInOut });
      if (index < last && isSame(state, at(index + 1).state)) {
        glides.push({
          spans: [{ index, from: 1, to: 0 }],
          wait: HOLD,
          duration: WALK,
          ease: easeInOut,
        });
      }
    }
    if (isStill) {
      const end = [{ index: last, from: 1, to: 1 }];
      glides.push({ spans: end, wait: 0, duration: 1, ease: easeOut });
    }
    onPlaying(true);
    run(
      glides,
      (index) => {
        if (index !== selected) select(index);
      },
      () => onPlaying(false),
    );
  }

  return {
    play,
    pause() {
      if (request === undefined) return;
      halt();
      paused = true;
      onPlaying(false);
    },
    select: (index) => goTo(index, undefined, Math.abs(index - selected) <= 1),
    next: () => (selected < last ? goTo(selected + 1) : goTo(last, 1)),
    previous: () =>
      position.index === last && position.progress === 1
        ? goTo(last)
        : goTo(Math.max(selected - 1, 0)),
    stop: halt,
  };
}
