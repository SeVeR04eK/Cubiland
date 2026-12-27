import { type CubeState, cubeStateFromMoves } from '@/shared/lib/cubeState';
import { type CubePose, easeInOut, HOLD, restProgress, turnTime } from '@/shared/ui';

import type { VideoPart } from '../api/types';
import type { LessonGuide } from './lessonGuides';
import { passagesOf } from './moves';

/** Milliseconds to read one character, at the pace of subtitles. */
const READING = 1000 / 15;
/** The shortest time for a caption. */
const SHORTEST = 2000;
/** How long the cube is still to be seen after its last move. */
const AFTER_MOVES = 1000;

/** A span of the video, in milliseconds from its beginning. */
interface Span {
  start: number;
  end: number;
}

interface TimedMove extends Span {
  /** The cube before the move. */
  state: CubeState;
  move: string;
}

export interface Scene extends Span {
  /** The number of its part. */
  part: number;
  caption: string;
  moves: TimedMove[];
  /** The cube after its moves, or during a scene without any. */
  rest: CubePose;
  /** In place of the cube. */
  picture?: { src: string; alt: string };
}

export interface Mark extends Span {
  title: string;
}

export interface Video {
  scenes: Scene[];
  /** The parts of the video. If there is only one, its moves. */
  marks: Mark[];
  duration: number;
}

const readingTime = (text: string) => Math.max(text.length * READING, SHORTEST);

/** Gives everything in the script its time, and each scene its cube. */
export function videoFrom(parts: VideoPart[], guide: LessonGuide): Video {
  const passages = passagesOf(
    parts.flatMap(({ scenes }) => scenes),
    guide,
  );
  const scenes: Scene[] = [];
  const marks: Mark[] = [];
  let time = 0;
  let passage = 0;
  let rest = guide.cube;

  parts.forEach(({ title, scenes: blocks }, part) => {
    const begin = time;
    blocks.forEach((block, index) => {
      const start = time;
      if (block.type === 'moves') {
        const moves = passages[passage]!.map(({ state, move }, place) => {
          // The caption is read before the first one.
          time += place === 0 ? readingTime(block.description) : HOLD;
          const turn = { state, move, start: time, end: time + turnTime(move) };
          time = turn.end;
          return turn;
        });
        passage += 1;
        const last = moves.at(-1)!;
        rest = { state: cubeStateFromMoves(last.move, last.state) };
        time += AFTER_MOVES;
        scenes.push({ part, start, end: time, caption: block.description, moves, rest });
        return;
      }
      if (block.type === 'image') {
        const caption = block.caption ?? '';
        time += readingTime(caption || block.alt);
        const picture = { src: block.src, alt: block.alt };
        scenes.push({ part, start, end: time, caption, moves: [], rest, picture });
        return;
      }
      time += readingTime(block.text);
      // The cube that the next moves of this part begin with is what the text is about.
      const isBeforeMoves = blocks.slice(index).some(({ type }) => type === 'moves');
      const next = isBeforeMoves ? passages[passage]![0]! : undefined;
      if (next) rest = { state: next.state };
      scenes.push({ part, start, end: time, caption: block.text, moves: [], rest });
    });
    marks.push({ title, start: begin, end: time });
  });

  return { scenes, marks: marks.length > 1 ? marks : marksOfMoves(scenes, time), duration: time };
}

/** A mark for every move, from the end of the one before it. */
function marksOfMoves(scenes: Scene[], duration: number): Mark[] {
  const moves = scenes.flatMap((scene) => scene.moves);
  return moves.map(({ move, end }, index) => ({
    title: move,
    start: moves[index - 1]?.end ?? 0,
    end: index === moves.length - 1 ? duration : end,
  }));
}

/** Which span the time falls into. At the very end it is the last one. */
export function indexAt(spans: Span[], time: number): number {
  const index = spans.findIndex(({ end }) => time < end);
  return index === -1 ? spans.length - 1 : index;
}

/** The move that turns or comes next, or -1 when there is none. */
export const moveAt = ({ moves }: Scene, time: number): number =>
  moves.findIndex(({ end }) => time < end);

/** The cube at a moment of the scene. If it stands still, a move is shown without turning. */
export function poseAt(scene: Scene, time: number, isStill = false): CubePose {
  const current = scene.moves[moveAt(scene, time)];
  if (!current) return scene.rest;
  const { state, move, start, end } = current;
  if (time <= start) return { state, move, progress: 0 };
  const progress = isStill ? restProgress(move) : easeInOut((time - start) / (end - start));
  return { state, move, progress };
}

/** Minutes and seconds, such as 1:05. */
export function clock(time: number): string {
  const seconds = Math.floor(time / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
