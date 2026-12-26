import {
  before,
  CFOP_LESSON_IDS,
  CORNERS_PLACED,
  CROSS_BELOW,
  EDGES_PLACED,
  SCRAMBLED,
  SECOND_LAYER,
  YELLOW_CROSS,
  YELLOW_FACE,
} from './lessonCubes';
import type { LessonGuide } from './lessonGuides';

/** What the pages show for the lessons about CFOP, where yellow is always on top. */
export const CFOP_GUIDES: Record<string, LessonGuide> = {
  [CFOP_LESSON_IDS.fourSteps]: {
    cube: { state: EDGES_PLACED },
    isResult: false,
    outcome: 'You know the four steps of CFOP.',
    purpose: 'explains the four steps',
  },
  [CFOP_LESSON_IDS.crossBelow]: {
    cube: { state: CROSS_BELOW },
    isResult: true,
    end: CROSS_BELOW,
    outcome: 'You can build the cross at the bottom.',
    purpose: 'builds the white cross at the bottom',
  },
  [CFOP_LESSON_IDS.planTheCross]: {
    // Only the edges that the plan is about.
    cube: { state: before("R' F D2 L U' B R2", CROSS_BELOW) },
    isResult: false,
    outcome: 'You can plan a cross before the first turn.',
    purpose: 'plans the cross before the first turn',
  },
  [CFOP_LESSON_IDS.readyPairs]: {
    cube: { state: before("U R U' R'", SECOND_LAYER) },
    isResult: false,
    end: SECOND_LAYER,
    outcome: 'You can bring a corner and its edge home together.',
    purpose: 'brings a corner and its edge home together',
  },
  [CFOP_LESSON_IDS.makeAPair]: {
    cube: { state: before("U' R U R' U2 R U' R'", SECOND_LAYER) },
    isResult: false,
    end: SECOND_LAYER,
    outcome: 'You can join a corner and an edge on top.',
    purpose: 'joins a corner and an edge on top',
  },
  [CFOP_LESSON_IDS.whiteOnTop]: {
    cube: { state: before("R U2 R' U' R U R'", SECOND_LAYER) },
    isResult: false,
    end: SECOND_LAYER,
    outcome: 'You can solve pairs with white on top.',
    purpose: 'solves pairs with white on top',
  },
  [CFOP_LESSON_IDS.stuckPieces]: {
    cube: { state: before("U R U' R' U' F' U F", SECOND_LAYER) },
    isResult: false,
    end: SECOND_LAYER,
    outcome: 'You can solve the first two layers in pairs.',
    purpose: 'gets pieces out of the wrong slot',
  },
  [CFOP_LESSON_IDS.lookAhead]: {
    cube: { state: SECOND_LAYER },
    isResult: true,
    outcome: 'You can look for the next pair while you turn.',
    purpose: 'finds the next pair while you turn',
  },
  [CFOP_LESSON_IDS.yellowCross]: {
    cube: { state: YELLOW_CROSS },
    isResult: true,
    end: YELLOW_CROSS,
    fromAbove: true,
    outcome: 'You can make the yellow cross with one sequence.',
    purpose: 'makes the yellow cross with one sequence',
  },
  [CFOP_LESSON_IDS.yellowFace]: {
    cube: { state: YELLOW_FACE },
    isResult: true,
    end: YELLOW_FACE,
    fromAbove: true,
    outcome: 'You can make the top yellow with one sequence.',
    purpose: 'makes the top yellow with one sequence',
  },
  [CFOP_LESSON_IDS.lastCorners]: {
    cube: { state: CORNERS_PLACED },
    isResult: true,
    end: CORNERS_PLACED,
    fromAbove: true,
    outcome: 'You can place the last corners with one sequence.',
    purpose: 'places the last corners with one sequence',
  },
  [CFOP_LESSON_IDS.lastEdges]: {
    cube: { state: EDGES_PLACED },
    isResult: true,
    end: EDGES_PLACED,
    fromAbove: true,
    outcome: 'You can place the last edges with one sequence.',
    purpose: 'places the last edges with one sequence',
  },
  [CFOP_LESSON_IDS.cfopSolve]: {
    cube: { state: SCRAMBLED },
    isResult: false,
    outcome: 'You can solve a cube with CFOP.',
    purpose: 'puts all steps of CFOP together',
  },
};
