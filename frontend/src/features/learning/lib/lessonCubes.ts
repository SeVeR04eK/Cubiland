import { type CubeState, cubeStateFromMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';
import type { CubePose } from '@/shared/ui';

/** The moves are what the first lesson is about. */
export const HALFWAY_TURN: CubePose = { state: SOLVED_CUBE, move: 'R', progress: 30 / 90 };

// X is a piece that does not matter for the step.
export const WHITE_CROSS: CubeState = {
  U: 'XWXWWWXWX',
  F: 'XGXXGXXXX',
  R: 'XRXXRXXXX',
  D: 'XXXXXXXXX',
  L: 'XXXXXXXXX',
  B: 'XXXXXXXXX',
};

export const FIRST_LAYER: CubeState = {
  ...WHITE_CROSS,
  U: 'WWWWWWWWW',
  F: 'GGGXGXXXX',
  R: 'RRRXRXXXX',
};

/** The first two layers are solved, and the cube is held with yellow on top. */
const SECOND_LAYER: CubeState = {
  ...WHITE_CROSS,
  U: 'XXXXYXXXX',
  F: 'XXXGGGGGG',
  R: 'XXXOOOOOO',
};
const YELLOW_FACE: CubeState = { ...SECOND_LAYER, U: 'YYYYYYYYY' };

interface BeginnerLesson {
  title: string;
  cube: CubePose;
  /** Published in backend/content/courses. The others are still being written. */
  isOpen?: boolean;
}

/** The lessons that lead a beginner from the first turn to a full solve. */
export const BEGINNER_LESSONS: readonly BeginnerLesson[] = [
  { title: 'Notation', cube: HALFWAY_TURN, isOpen: true },
  { title: 'White cross', cube: { state: WHITE_CROSS }, isOpen: true },
  { title: 'First-layer corners', cube: { state: FIRST_LAYER }, isOpen: true },
  { title: 'Second layer', cube: { state: SECOND_LAYER } },
  { title: 'Yellow cross', cube: { state: { ...SECOND_LAYER, U: 'XYXYYYXYX' } } },
  { title: 'Yellow face', cube: { state: YELLOW_FACE } },
  {
    title: 'Corner placement',
    cube: { state: { ...YELLOW_FACE, F: 'GXGGGGGGG', R: 'OXOOOOOOO' } },
  },
  {
    title: 'Edge placement',
    cube: { state: { ...YELLOW_FACE, F: 'GGGGGGGGG', R: 'OOOOOOOOO' } },
  },
  {
    title: 'Full solve',
    cube: {
      state: cubeStateFromMoves("D F U' R' U' L F2 L2 F' D L2 F L2 D2 F2 R2 U2 B2 R2 F2 U2"),
    },
  },
];

/** From backend/content/courses, where the ids are the same everywhere. */
export const BEGINNER_COURSE_ID = '27bae468-cb26-4ba9-ade5-fdb35b84b733';
export const LESSON_IDS = {
  notation: '87fd83df-e0e7-4f9a-a4b5-1a81cd8c3b34',
  whiteCross: '0d2c9c94-593c-415b-9cfc-9a701885b696',
  firstLayerCorners: '41ba4854-44e2-440a-b5db-9630f0dd4a8f',
};
