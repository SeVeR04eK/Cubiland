import { type CubeState, cubeStateFromMoves, splitMoves } from '@/shared/lib/cubeState';

import type { LessonBlock } from '../api/types';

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

/** Says what a move of one face does; nothing for the moves that no lesson explains yet. */
export function describeMove(move: string): string {
  const [face, edge, there, back] = FACE_MOVES[move.charAt(0)] ?? [];
  if (!face || !/^.[2']?$/.test(move)) return '';
  if (move.endsWith('2')) return `${face} face, half turn.`;
  return `${face} face. Its ${edge} edge moves ${move.endsWith("'") ? back : there}.`;
}

/**
 * The moves in the text of a lesson, one after another. Every passage with
 * moves begins with the same cube.
 */
export function lessonMoves(blocks: LessonBlock[], start: CubeState): LessonMove[] {
  return blocks.flatMap((block) => {
    if (block.type !== 'moves') return [];
    const moves = splitMoves(block.notation);
    return moves.map((move, index) => ({
      state: index === 0 ? start : cubeStateFromMoves(moves.slice(0, index).join(' '), start),
      move,
      // The text explains a single move itself.
      description: moves.length === 1 ? block.description : describeMove(move),
    }));
  });
}
