import { type CubeState, cubeStateFromMoves, parseMove, splitMoves } from '@/shared/lib/cubeState';
import { prefersReducedMotion } from '@/shared/lib/prefersReducedMotion';

/** How long a quarter turn takes; a half turn takes half as long again. */
const QUARTER_TURN = 340;
/** How much faster the moves of an earlier call run once a new call waits for them. */
const HURRY = 2.2;

/** A state, and how far a move that starts from it has come: 0 to 1. */
export interface CubePose {
  state: CubeState;
  move?: string;
  progress?: number;
}

export interface CubeTurnerOptions {
  /** Shows the pose. It runs once per frame during a turn, so keep it cheap. */
  draw: (pose: CubePose) => void;
  /** Called when a move begins. */
  onMove?: (move: string) => void;
  /** Called when no move is left. */
  onRest?: () => void;
  /** Milliseconds for a quarter turn; slower where the turn is the lesson. */
  quarterTurn?: () => number | undefined;
}

export interface CubeTurner {
  /** Makes these moves, after the ones that are still waiting. */
  turn: (moves: string) => void;
  /** Shows a pose at once and forgets the moves that were left. */
  show: (pose: CubePose) => void;
  /** Stands still in the middle of a move, for when the cube leaves the page. */
  stop: () => void;
}

/** Whether two moves are the same turn, also if they are written differently. */
function isSameTurn(move: string, other: string | undefined): boolean {
  return (
    other !== undefined && JSON.stringify(parseMove(move)) === JSON.stringify(parseMove(other))
  );
}

/** Starts and ends gently, as a hand turns a layer. */
function easeInOut(time: number): number {
  return time < 0.5 ? 4 * time ** 3 : 1 - (2 - 2 * time) ** 3 / 2;
}

/**
 * Turns the layers of a cube one move after another. Another call never waits
 * for long: the moves before it speed up, without a jump. With Reduced Motion
 * the moves are done at once.
 */
export function createCubeTurner(initial: CubePose, options: CubeTurnerOptions): CubeTurner {
  const { draw, onMove, onRest, quarterTurn } = options;
  let pose = initial;
  /** The first one is the move under way. */
  let queue: { move: string; hurried: boolean }[] = [];
  let request: number | undefined;

  function setPose(next: CubePose) {
    pose = next;
    draw(pose);
  }

  function stop() {
    if (request !== undefined) cancelAnimationFrame(request);
    request = undefined;
    queue = [];
  }

  function show(next: CubePose) {
    stop();
    setPose(next);
  }

  function run() {
    let before: number | undefined;
    /** How much of the move's time has passed, 0 to 1. */
    let share = 0;
    let from = 0;

    // One loop for all moves, so that no frame is lost between two of them.
    function step(now: number) {
      const current = queue[0];
      if (!current) {
        request = undefined;
        onRest?.();
        return;
      }
      const { move, hurried } = current;
      if (share === 0) {
        // A layer that already stands in the middle of this move goes on from there.
        from = isSameTurn(move, pose.move) ? (pose.progress ?? 0) : 0;
        onMove?.(move);
      }

      // A tab in the background gets no frames; do not jump when it returns.
      const passed = Math.min(now - (before ?? now - 16), 50);
      before = now;
      // Hurrying or another duration changes the speed and not the position, so
      // nothing jumps.
      const half = Math.abs(parseMove(move).quarters) === 2;
      const duration = (quarterTurn?.() ?? QUARTER_TURN) * (half ? 1.5 : 1);
      share += (passed * (hurried ? HURRY : 1)) / duration;
      if (share < 1) {
        const progress = from + (1 - from) * easeInOut(share);
        setPose({ state: pose.state, move, progress });
      } else {
        queue = queue.slice(1);
        share = 0;
        setPose({ state: cubeStateFromMoves(move, pose.state) });
      }
      request = requestAnimationFrame(step);
    }
    request = requestAnimationFrame(step);
  }

  function turn(moves: string) {
    const next = splitMoves(moves);
    if (next.length === 0) return;
    if (prefersReducedMotion()) {
      // The setting can change during a turn, so finish what is left of it first.
      const [current, ...waiting] = queue.map(({ move }) => move);
      stop();
      if (current) setPose({ state: cubeStateFromMoves(current, pose.state) });
      for (const move of [...waiting, ...next]) {
        onMove?.(move);
        setPose({ state: cubeStateFromMoves(move, pose.state) });
      }
      onRest?.();
      return;
    }

    queue = [
      ...queue.map(({ move }) => ({ move, hurried: true })),
      ...next.map((move) => ({ move, hurried: false })),
    ];
    if (request === undefined) run();
  }

  return { turn, show, stop };
}
