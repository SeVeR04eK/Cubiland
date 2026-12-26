import type { CubeState } from '@/shared/lib/cubeState';

import {
  ADVANCED_F2L_LESSON_IDS,
  before,
  CROSS_BELOW,
  SECOND_LAYER,
  TWO_SLOTS_LEFT,
  YELLOW_CROSS,
} from './lessonCubes';
import type { LessonGuide } from './lessonGuides';

/** The cube of a lesson before the moves of one of its cases. */
const pairs = (moves: string, end: CubeState) => ({
  cube: { state: before(moves, end) },
  isResult: false,
  end,
});

/** What the pages show for the lessons of Advanced F2L. */
export const ADVANCED_F2L_GUIDES: Record<string, LessonGuide> = {
  [ADVANCED_F2L_LESSON_IDS.allFourSlots]: {
    ...pairs("U' R' U R", SECOND_LAYER),
    outcome: 'You can fill every slot from the front.',
    purpose: 'fills every slot from the front',
  },
  [ADVANCED_F2L_LESSON_IDS.pairsAtTheBack]: {
    ...pairs("R' U2 R U R' U' R", SECOND_LAYER),
    outcome: 'You can make a pair for the slots at the back.',
    purpose: 'makes pairs for the slots at the back',
  },
  [ADVANCED_F2L_LESSON_IDS.hammer]: {
    ...pairs("F R' F' R", SECOND_LAYER),
    outcome: 'You can solve pairs with the hammer.',
    purpose: 'solves pairs with four quick moves',
  },
  [ADVANCED_F2L_LESSON_IDS.emptySlots]: {
    ...pairs("R' U R2 U R'", TWO_SLOTS_LEFT),
    outcome: 'You can save moves with an empty slot.',
    purpose: 'saves moves with an empty slot',
  },
  [ADVANCED_F2L_LESSON_IDS.keyhole]: {
    ...pairs("D' L' U L D", TWO_SLOTS_LEFT),
    outcome: 'You can bring a single piece home.',
    purpose: 'brings a single piece home',
  },
  [ADVANCED_F2L_LESSON_IDS.crossAndAPair]: {
    cube: { state: CROSS_BELOW },
    isResult: false,
    outcome: 'You can plan the first pair with the cross.',
    purpose: 'plans the first pair with the cross',
  },
  [ADVANCED_F2L_LESSON_IDS.nextPair]: {
    cube: { state: TWO_SLOTS_LEFT },
    isResult: false,
    outcome: 'You know where to look for the next pair.',
    purpose: 'shows where to look for the next pair',
  },
  [ADVANCED_F2L_LESSON_IDS.crossForFree]: {
    ...pairs("R' F R F'", YELLOW_CROSS),
    outcome: 'You can get the yellow cross with the last pair.',
    purpose: 'makes the yellow cross with the last pair',
  },
  [ADVANCED_F2L_LESSON_IDS.pairsWithoutAStop]: {
    cube: { state: SECOND_LAYER },
    isResult: true,
    outcome: 'You know how to get faster in the first two layers.',
    purpose: 'finds out where you lose time',
  },
};
