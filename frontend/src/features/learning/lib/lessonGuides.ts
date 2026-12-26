import {
  type CubeState,
  cubeStateFromMoves,
  invertMoves,
  SOLVED_CUBE,
} from '@/shared/lib/cubeState';
import type { CubePose } from '@/shared/ui';

import {
  CORNERS_PLACED,
  EDGES_PLACED,
  FIRST_LAYER,
  HALFWAY_TURN,
  LESSON_IDS,
  SCRAMBLED,
  SECOND_LAYER,
  WHITE_CROSS,
  YELLOW_CROSS,
  YELLOW_FACE,
} from './lessonCubes';

/** What the pages show for a lesson that is not part of its text. */
export interface LessonGuide {
  /** The cube that stands for the lesson. */
  cube: CubePose;
  /** Whether the reader holds that cube at the end of the lesson. */
  isResult: boolean;
  /**
   * The cube that every passage of moves in the text begins with, or one for each
   * of them.
   */
  start: CubeState | readonly [CubeState, ...CubeState[]];
  /** What the reader can do after the lesson. */
  outcome?: string;
  /** What the lesson does, after "it". */
  purpose?: string;
}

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

/** The cube that these moves make this one of. */
const before = (moves: string, after: CubeState) => cubeStateFromMoves(invertMoves(moves), after);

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
  [LESSON_IDS.notation]: {
    cube: HALFWAY_TURN,
    isResult: false,
    start: SOLVED_CUBE,
    outcome: 'You can read every move.',
  },
  [LESSON_IDS.whiteCross]: {
    cube: { state: WHITE_CROSS },
    isResult: true,
    start: DAISY,
    outcome: 'You can build the white cross.',
    purpose: 'builds the white cross',
  },
  [LESSON_IDS.firstLayerCorners]: {
    cube: { state: FIRST_LAYER },
    isResult: true,
    start: CORNER_ABOVE,
    outcome: 'You can solve the whole first layer.',
    purpose: 'completes the first layer',
  },
  [LESSON_IDS.secondLayer]: {
    cube: { state: SECOND_LAYER },
    isResult: true,
    start: [
      before("U R U' R' U' F' U F", SECOND_LAYER),
      before("U' L' U L U F U' F'", SECOND_LAYER),
    ],
    outcome: 'You can solve two of the three layers.',
    purpose: 'completes the second layer',
  },
  [LESSON_IDS.yellowCross]: {
    cube: { state: YELLOW_CROSS },
    isResult: true,
    start: before("F R U R' U' F'", YELLOW_CROSS),
    outcome: 'You can make the yellow cross.',
    purpose: 'begins the last layer with a yellow cross',
  },
  [LESSON_IDS.yellowFace]: {
    cube: { state: YELLOW_FACE },
    isResult: true,
    start: before("R U R' U R U2 R'", YELLOW_FACE),
    outcome: 'You can make the whole top yellow.',
    purpose: 'makes the whole top yellow',
  },
  [LESSON_IDS.cornerPlacement]: {
    cube: { state: CORNERS_PLACED },
    isResult: true,
    start: before("R' F R' B2 R F' R' B2 R2", CORNERS_PLACED),
    outcome: 'You can place the last corners.',
    purpose: 'moves the last corners to their places',
  },
  [LESSON_IDS.edgePlacement]: {
    cube: { state: EDGES_PLACED },
    isResult: true,
    start: before("R U' R U R U R U' R' U' R2", EDGES_PLACED),
    outcome: 'You can solve the whole cube.',
    purpose: 'solves the last edges, and with them the cube',
  },
  [LESSON_IDS.fullSolve]: {
    cube: { state: SCRAMBLED },
    isResult: false,
    start: SOLVED_CUBE,
    outcome: 'You can solve a cube without help.',
    purpose: 'puts all steps together',
  },
};

/** A lesson that is new in the content gets a plain cube until it has its own. */
export function lessonGuide(lessonId: string): LessonGuide {
  return GUIDES[lessonId] ?? UNKNOWN;
}
