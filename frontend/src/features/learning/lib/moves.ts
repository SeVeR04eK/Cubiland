import {
  type CubeState,
  cubeStateFromMoves,
  SOLVED_CUBE,
  splitMoves,
} from '@/shared/lib/cubeState';

import type { LessonBlock } from '../api/types';
import { before } from './lessonCubes';
import type { LessonGuide } from './lessonGuides';

/** One move of a lesson, ready to be shown on the cube. */
export interface LessonMove {
  /** The cube before the move. */
  state: CubeState;
  move: string;
  description: string;
}

/** Where a face goes, seen from the front: turned clockwise, and back. */
const FACE_MOVES: Record<string, [face: string, edge: string, there: string, back: string]> = {
  R: ['Right', 'front', 'up', 'down'],
  L: ['Left', 'front', 'down', 'up'],
  U: ['Upper', 'front', 'left', 'right'],
  D: ['Down', 'front', 'right', 'left'],
  F: ['Front', 'top', 'right', 'left'],
  B: ['Back', 'top', 'left', 'right'],
};

/** What else can turn, and the face that it follows. */
const OTHER_MOVES: Record<string, [part: string, face: string]> = {
  M: ['The layer between left and right', 'L'],
  E: ['The layer between up and down', 'D'],
  S: ['The layer between front and back', 'F'],
  x: ['The whole cube', 'R'],
  y: ['The whole cube', 'U'],
  z: ['The whole cube', 'F'],
};

/** Says what a move does. */
export function describeMove(move: string): string {
  const [letter, amount] = [move.charAt(0), move.replace(/^.w?/, '')];
  const [part, like] = OTHER_MOVES[letter] ?? [];
  if (part)
    return amount === '2' ? `${part}, half turn.` : `${part}. It turns like ${like}${amount}.`;

  const [face, edge, there, back] = FACE_MOVES[letter.toUpperCase()] ?? [];
  if (!face) return '';
  // "r" is short for "Rw".
  const isWide = move.includes('w') || letter !== letter.toUpperCase();
  const what = isWide ? `${face} face and the layer beside it` : `${face} face`;
  if (amount === '2') return `${what}, half turn.`;
  const whose = isWide ? 'Their' : 'Its';
  return `${what}. ${whose} ${edge} edge moves ${amount ? back : there}.`;
}

/**
 * The passages with moves in the text of a lesson. Each begins with the same
 * cube, or with the one that its moves turn into the end.
 */
export function passagesOf(
  blocks: LessonBlock[],
  { start: first = SOLVED_CUBE, end }: Pick<LessonGuide, 'start' | 'end'>,
): LessonMove[][] {
  const passages = blocks.filter((block) => block.type === 'moves');
  return passages.map((block) => {
    const start = end ? before(block.notation, end) : first;
    const moves = splitMoves(block.notation);
    return moves.map((move, index) => ({
      state: index === 0 ? start : cubeStateFromMoves(moves.slice(0, index).join(' '), start),
      move,
      // The text explains a single move itself.
      description: moves.length === 1 ? block.description : describeMove(move),
    }));
  });
}

/** Whether each passage is a case of its own, and not one more move to get to know. */
export const areCases = (passages: LessonMove[][]) =>
  passages.length > 1 && passages.some((moves) => moves.length > 1);
