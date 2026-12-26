import {
  type CubeState,
  cubeStateFromMoves,
  invertMoves,
  SOLVED_CUBE,
} from '@/shared/lib/cubeState';
import type { CubePose } from '@/shared/ui';

/** The cube that these moves turn into this one. */
export const before = (moves: string, after: CubeState) =>
  cubeStateFromMoves(invertMoves(moves), after);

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

/** The white cross on the bottom, with yellow on top. */
export const CROSS_BELOW: CubeState = {
  U: 'XXXXYXXXX',
  F: 'XXXXGXXGX',
  R: 'XXXXOXXOX',
  D: 'XWXWWWXWX',
  L: 'XXXXRXXRX',
  B: 'XXXXBXXBX',
};

/** The first two layers are solved, and the cube is held with yellow on top. */
export const SECOND_LAYER: CubeState = {
  ...WHITE_CROSS,
  U: 'XXXXYXXXX',
  F: 'XXXGGGGGG',
  R: 'XXXOOOOOO',
  D: 'WWWWWWWWW',
  L: 'XXXRRRRRR',
  B: 'XXXBBBBBB',
};
export const YELLOW_CROSS: CubeState = { ...SECOND_LAYER, U: 'XYXYYYXYX' };
export const YELLOW_FACE: CubeState = { ...SECOND_LAYER, U: 'YYYYYYYYY' };
export const CORNERS_PLACED: CubeState = {
  ...YELLOW_FACE,
  F: 'GXGGGGGGG',
  R: 'OXOOOOOOO',
  L: 'RXRRRRRRR',
  B: 'BXBBBBBBB',
};
/** Solved, and still held with yellow on top. */
export const EDGES_PLACED: CubeState = cubeStateFromMoves('z2');
export const SCRAMBLED: CubeState = cubeStateFromMoves(
  "D F U' R' U' L F2 L2 F' D L2 F L2 D2 F2 R2 U2 B2 R2 F2 U2",
);

interface BeginnerLesson {
  title: string;
  cube: CubePose;
}

/** The lessons that lead a beginner from the first turn to a full solve. */
export const BEGINNER_LESSONS: readonly BeginnerLesson[] = [
  { title: 'Notation', cube: HALFWAY_TURN },
  { title: 'White cross', cube: { state: WHITE_CROSS } },
  { title: 'First-layer corners', cube: { state: FIRST_LAYER } },
  { title: 'Second layer', cube: { state: SECOND_LAYER } },
  { title: 'Yellow cross', cube: { state: YELLOW_CROSS } },
  { title: 'Yellow face', cube: { state: YELLOW_FACE } },
  { title: 'Corner placement', cube: { state: CORNERS_PLACED } },
  { title: 'Edge placement', cube: { state: EDGES_PLACED } },
  { title: 'Full solve', cube: { state: SCRAMBLED } },
];

/** All ids are from backend/content/courses and the same everywhere. */
export const BEGINNER_COURSE_ID = '27bae468-cb26-4ba9-ade5-fdb35b84b733';
export const CFOP_COURSE_ID = 'eecf4d43-db86-4c1f-a6ea-be35f3297015';

export const LESSON_IDS = {
  notation: '87fd83df-e0e7-4f9a-a4b5-1a81cd8c3b34',
  whiteCross: '0d2c9c94-593c-415b-9cfc-9a701885b696',
  firstLayerCorners: '41ba4854-44e2-440a-b5db-9630f0dd4a8f',
  secondLayer: '096882fa-cfee-4dba-9be5-012b5acc54c2',
  yellowCross: '80bd99c2-429b-4004-a1ff-dbe2eaa8c8fd',
  yellowFace: 'b2fb2a6d-717d-4ed5-adaa-2a48beabdca8',
  cornerPlacement: '9d70e5cb-199a-4e17-82b0-e0ce4d8fda44',
  edgePlacement: '17f40e79-13af-40aa-9464-14ce0ea27334',
  fullSolve: 'cc9707dd-851a-4349-8d6c-c90fc069b719',
};
export const CFOP_LESSON_IDS = {
  fourSteps: 'de7037dc-6997-4373-ad75-551877c05708',
  crossBelow: 'a8c55b82-7d0c-4c14-9b82-152cc2dc4d7c',
  planTheCross: '80ebc2cc-4fb6-4416-b794-6b284d635beb',
  readyPairs: '5aad0ace-e90b-45f3-941d-f49d4983273c',
  makeAPair: '462ac34c-3219-4b51-b179-79aadb79acaf',
  whiteOnTop: 'e9de2cc9-7875-4f47-afd6-f01e9b39f459',
  stuckPieces: 'c58bf855-cba2-4199-b40c-8957310cfb0f',
  lookAhead: '6fe95d28-2649-4987-9a15-94cb132a178b',
  yellowCross: 'fbe093d9-197f-40eb-bba2-1cc5298b5159',
  yellowFace: '49e6a630-c037-44a0-9c9b-933a603ccf99',
  lastCorners: '91ec492e-45c4-47e7-a16b-499a61538aa4',
  lastEdges: '835878a6-872f-41c1-9457-87544d586a02',
  cfopSolve: '3c051a35-907e-472f-b8a1-65db4bee8dc0',
};
