import { type CubeState, cubeStateFromMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';
import type { CubePose } from '@/shared/ui';

/** What the pages show for a lesson that is not part of its text. */
export interface LessonGuide {
  /** The cube that stands for the lesson. */
  cube: CubePose;
  /** Whether the reader holds that cube at the end of the lesson. */
  isResult: boolean;
  /** The cube that the moves in the text begin with. */
  start: CubeState;
  /** What the reader can do after the lesson. */
  outcome?: string;
  /** What the lesson does, after "it". */
  purpose?: string;
}

// X is a piece that does not matter for the step.
const WHITE_CROSS: CubeState = {
  U: 'XWXWWWXWX',
  F: 'XGXXGXXXX',
  R: 'XRXXRXXXX',
  D: 'XXXXXXXXX',
  L: 'XXXXXXXXX',
  B: 'XXXXXXXXX',
};

const FIRST_LAYER: CubeState = {
  ...WHITE_CROSS,
  U: 'WWWWWWWWW',
  F: 'GGGXGXXXX',
  R: 'RRRXRXXXX',
};

/** Four white edges around the yellow centre; the front one is above its own centre. */
const DAISY: CubeState = {
  U: 'XWXWYWXWX',
  F: 'XGXXGXXXX',
  R: 'XXXXOXXXX',
  D: 'XXXXWXXXX',
  L: 'XXXXRXXXX',
  B: 'XXXXBXXXX',
};

/** The first layer on the bottom, with one corner taken out by the moves that put it back. */
const CORNER_ABOVE = cubeStateFromMoves("U R U' R'", {
  U: 'XXXXYXXXX',
  F: 'XXXXGXGGG',
  R: 'XXXXOXOOO',
  D: 'WWWWWWWWW',
  L: 'XXXXRXRRR',
  B: 'XXXXBXBBB',
});

const UNKNOWN: LessonGuide = {
  cube: {
    state: {
      U: 'XXXXWXXXX',
      F: 'XXXXGXXXX',
      R: 'XXXXRXXXX',
      D: 'XXXXYXXXX',
      L: 'XXXXOXXXX',
      B: 'XXXXBXXXX',
    },
  },
  isResult: false,
  start: SOLVED_CUBE,
};

/** By the ids in backend/content/courses, which are the same everywhere. */
const GUIDES: Record<string, LessonGuide> = {
  // Notation
  '87fd83df-e0e7-4f9a-a4b5-1a81cd8c3b34': {
    cube: { state: SOLVED_CUBE, move: 'R', progress: 30 / 90 },
    isResult: false,
    start: SOLVED_CUBE,
    outcome: 'You can read every move.',
  },
  // White cross
  '0d2c9c94-593c-415b-9cfc-9a701885b696': {
    cube: { state: WHITE_CROSS },
    isResult: true,
    start: DAISY,
    outcome: 'You can build the white cross.',
    purpose: 'builds the white cross',
  },
  // First-layer corners
  '41ba4854-44e2-440a-b5db-9630f0dd4a8f': {
    cube: { state: FIRST_LAYER },
    isResult: true,
    start: CORNER_ABOVE,
    outcome: 'You can solve the whole first layer.',
    purpose: 'completes the first layer',
  },
};

/** A lesson that is new in the content gets a plain cube until it has its own. */
export function lessonGuide(lessonId: string): LessonGuide {
  return GUIDES[lessonId] ?? UNKNOWN;
}
