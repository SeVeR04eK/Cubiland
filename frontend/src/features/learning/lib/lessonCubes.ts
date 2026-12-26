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
/** As above, but with two slots still empty: the front left one and the back right one. */
export const TWO_SLOTS_LEFT: CubeState = {
  ...SECOND_LAYER,
  F: 'XXXXGGXGG',
  R: 'XXXOOXOOX',
  D: 'XWWWWWWWX',
  L: 'XXXRRXRRX',
  B: 'XXXXBBXBB',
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
export const FULL_CFOP_COURSE_ID = 'dcf551c0-4b1b-4c15-bd95-c7d20653b0e5';
export const ADVANCED_F2L_COURSE_ID = 'e29749a9-fe9d-4162-82fb-f921700421ab';
export const FINGER_TRICKS_COURSE_ID = 'e1b74e05-cab0-47e1-beeb-23c94349a5db';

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
export const FULL_CFOP_LESSON_IDS = {
  howToLearn: '51845180-3155-4e9e-b03b-524b2bca0267',
  edgesOnly: '3f7737e1-a716-471e-8ec8-191f437d610a',
  cornersOnly: 'b3d09caf-5032-41b1-99da-16daedee78d7',
  tAndJ: '43e6a29d-3b6b-49e3-a346-c450f63061b4',
  fAndR: 'b38f2559-bb9d-4e6b-9f01-2a84096dbee2',
  gCases: 'fde5f9a1-b610-4fe0-9bdd-c705ffa8f66d',
  oppositeCorners: '0c48598e-f6ad-409f-9aa4-ae7ad708e38d',
  pllInOneLook: '1722f279-28a4-4283-b5f6-00d27a096fbf',
  sevenCrosses: '0e22be83-5453-4e31-a453-597279069307',
  tAndC: 'a2e64aa6-ec44-4d62-bf3e-0b2b7dddc281',
  knights: '5fab79eb-fd72-42be-83e1-8955ff1ff535',
  lines: '48d71171-6098-48eb-87b4-61e9dc474724',
  bigLightning: '0915a918-4206-47aa-af4c-4c99bb692f24',
  squaresAndLightning: '27be5ee8-e995-4e23-8a7b-3e8822720c4c',
  fishAndW: '303a5961-9c45-4d8d-b877-7430be04ad59',
  pShapes: 'c04e1254-5445-424d-86ac-3ee11d98c018',
  lShapes: '058d885c-fe1f-40e0-b97e-a65e44e9fc22',
  awkwardShapes: '911231af-4560-44d4-b55f-b948ddd27d8c',
  dots: '31643fd8-7ac1-4503-a379-bf221e27e912',
  lastLayerInTwoLooks: 'aca620d5-0a32-4e98-99c9-63c272688dc3',
};
export const ADVANCED_F2L_LESSON_IDS = {
  allFourSlots: 'e96c8b23-815b-4cb7-8559-42e5262c0432',
  pairsAtTheBack: '5adc9d13-c8fe-489f-a4bc-afdfa4c09211',
  hammer: '3c6a7694-66e2-4eb2-9449-ef70b05ea8ba',
  emptySlots: 'f638805a-40b0-4568-808f-ecb0d0259040',
  keyhole: '950528f0-820e-4194-aadd-b3a8dfb0b77f',
  crossAndAPair: '88296721-149a-4006-9247-a18d6b65e066',
  nextPair: '273209f0-3cc5-41b3-ae70-72042effcdf9',
  crossForFree: '0e979fa3-a59d-45a4-8a74-34b4b60c93cd',
  pairsWithoutAStop: '08c1aa6c-1103-4ba9-b442-a1a935ba8161',
};
export const FINGER_TRICKS_LESSON_IDS = {
  holdTheCube: '008145a1-3b1d-40fd-9e0c-a79f4e0358d6',
  topLayer: '28f666d6-3a25-4386-b5d1-e8946d979f58',
  front: '952e6513-9f5e-4700-ba46-025988438d8f',
  wideTurnsAndM: 'e7592b12-4b3e-44c2-a54f-b4571ac09ca5',
  bottomLayer: '83523c28-e70e-45f8-8dc8-02cfa7f69012',
  evenlyNotFast: 'fec9786b-ddd8-4e9f-a74b-65df89a52e3e',
};
