import { type CubeState, cubeStateFromMoves, splitMoves } from '@/shared/lib/cubeState';

import type { LessonBlock } from '../api/types';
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

  const [face, edge, there, back] = FACE_MOVES[letter] ?? [];
  if (!face) return '';
  const what = move.includes('w') ? `${face} face and the layer beside it` : `${face} face`;
  if (amount === '2') return `${what}, half turn.`;
  const whose = move.includes('w') ? 'Their' : 'Its';
  return `${what}. ${whose} ${edge} edge moves ${amount ? back : there}.`;
}

/**
 * The moves in the text of a lesson, one after another. Every passage with
 * moves begins with the same cube, unless there is one for each of them.
 */
export function lessonMoves(blocks: LessonBlock[], starts: LessonGuide['start']): LessonMove[] {
  const passages = blocks.filter((block) => block.type === 'moves');
  return passages.flatMap((block, passage) => {
    const start = 'U' in starts ? starts : (starts[passage] ?? starts[0]);
    const moves = splitMoves(block.notation);
    return moves.map((move, index) => ({
      state: index === 0 ? start : cubeStateFromMoves(moves.slice(0, index).join(' '), start),
      move,
      // The text explains a single move itself.
      description: moves.length === 1 ? block.description : describeMove(move),
    }));
  });
}
