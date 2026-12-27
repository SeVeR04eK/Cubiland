import { plural, t } from '@lingui/core/macro';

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

interface FaceMove {
  face: string;
  /** With the layer beside it. */
  wide: string;
  /** Where its edge goes, seen from the front, clockwise and back. Two layers are plural. */
  there: (layers: number) => string;
  back: (layers: number) => string;
}

const FACE_MOVES: Record<string, FaceMove> = {
  R: {
    face: t`Right face`,
    wide: t`Right face and the layer beside it`,
    there: (layers) =>
      plural(layers, { one: 'Its front edge moves up.', other: 'Their front edge moves up.' }),
    back: (layers) =>
      plural(layers, { one: 'Its front edge moves down.', other: 'Their front edge moves down.' }),
  },
  L: {
    face: t`Left face`,
    wide: t`Left face and the layer beside it`,
    there: (layers) =>
      plural(layers, { one: 'Its front edge moves down.', other: 'Their front edge moves down.' }),
    back: (layers) =>
      plural(layers, { one: 'Its front edge moves up.', other: 'Their front edge moves up.' }),
  },
  U: {
    face: t`Upper face`,
    wide: t`Upper face and the layer beside it`,
    there: (layers) =>
      plural(layers, { one: 'Its front edge moves left.', other: 'Their front edge moves left.' }),
    back: (layers) =>
      plural(layers, {
        one: 'Its front edge moves right.',
        other: 'Their front edge moves right.',
      }),
  },
  D: {
    face: t`Down face`,
    wide: t`Down face and the layer beside it`,
    there: (layers) =>
      plural(layers, {
        one: 'Its front edge moves right.',
        other: 'Their front edge moves right.',
      }),
    back: (layers) =>
      plural(layers, { one: 'Its front edge moves left.', other: 'Their front edge moves left.' }),
  },
  F: {
    face: t`Front face`,
    wide: t`Front face and the layer beside it`,
    there: (layers) =>
      plural(layers, { one: 'Its top edge moves right.', other: 'Their top edge moves right.' }),
    back: (layers) =>
      plural(layers, { one: 'Its top edge moves left.', other: 'Their top edge moves left.' }),
  },
  B: {
    face: t`Back face`,
    wide: t`Back face and the layer beside it`,
    there: (layers) =>
      plural(layers, { one: 'Its top edge moves left.', other: 'Their top edge moves left.' }),
    back: (layers) =>
      plural(layers, { one: 'Its top edge moves right.', other: 'Their top edge moves right.' }),
  },
};

/** What else can turn, and the face that it follows. */
const OTHER_MOVES: Record<string, [part: string, face: string]> = {
  M: [t`The layer between left and right`, 'L'],
  E: [t`The layer between up and down`, 'D'],
  S: [t`The layer between front and back`, 'F'],
  x: [t`The whole cube`, 'R'],
  y: [t`The whole cube`, 'U'],
  z: [t`The whole cube`, 'F'],
};

/** Says what a move does. */
export function describeMove(move: string): string {
  const [letter, amount] = [move.charAt(0), move.replace(/^.w?/, '')];
  const [part, like] = OTHER_MOVES[letter] ?? [];
  if (part) {
    const other = `${like}${amount}`;
    return amount === '2' ? t`${part}, half turn.` : t`${part}. It turns like ${other}.`;
  }

  const faceMove = FACE_MOVES[letter.toUpperCase()];
  if (!faceMove) return '';
  // "r" is short for "Rw".
  const isWide = move.includes('w') || letter !== letter.toUpperCase();
  const what = isWide ? faceMove.wide : faceMove.face;
  if (amount === '2') return t`${what}, half turn.`;
  const goes = amount ? faceMove.back : faceMove.there;
  return `${what}. ${goes(isWide ? 2 : 1)}`;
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
