import type { CubeState } from '@/shared/lib/cubeState';

import {
  before,
  EDGES_PLACED,
  FULL_CFOP_LESSON_IDS,
  YELLOW_CROSS,
  YELLOW_FACE,
} from './lessonCubes';
import type { LessonGuide } from './lessonGuides';

/** A lesson about a group of cases. The moves of the first one give it its cube. */
const casesUntil =
  (end: CubeState) =>
  (moves: string, cases: string): LessonGuide => ({
    cube: { state: before(moves, end) },
    isResult: false,
    end,
    fromAbove: true,
    outcome: `You can solve ${cases}.`,
    purpose: `is about ${cases}`,
  });
const pllCases = casesUntil(EDGES_PLACED);
const ollCases = casesUntil(YELLOW_FACE);

/** What the pages show for the lessons about all cases of the last layer. */
export const FULL_CFOP_GUIDES: Record<string, LessonGuide> = {
  [FULL_CFOP_LESSON_IDS.howToLearn]: {
    cube: { state: YELLOW_CROSS },
    isResult: false,
    outcome: 'You have a plan for all 78 cases.',
    purpose: 'makes a plan for all 78 cases',
  },
  [FULL_CFOP_LESSON_IDS.edgesOnly]: pllCases(
    "M2 U M U2 M' U M2",
    'the PLL cases with finished corners',
  ),
  [FULL_CFOP_LESSON_IDS.cornersOnly]: pllCases(
    "x R' U R' D2 R U' R' D2 R2 x'",
    'the PLL cases with finished edges',
  ),
  [FULL_CFOP_LESSON_IDS.tAndJ]: pllCases(
    "R U R' U' R' F R2 U' R' U' R U R' F'",
    'the cases T, Ja and Jb',
  ),
  [FULL_CFOP_LESSON_IDS.fAndR]: pllCases(
    "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R",
    'the cases F, Ra and Rb',
  ),
  [FULL_CFOP_LESSON_IDS.gCases]: pllCases(
    "R2 U R' U R' U' R U' R2 U' D R' U R D' U'",
    'the four G cases',
  ),
  [FULL_CFOP_LESSON_IDS.oppositeCorners]: pllCases(
    "F R U' R' U' R U R' F' R U R' U' R' F R F'",
    'the cases Y, V, Na and Nb',
  ),
  [FULL_CFOP_LESSON_IDS.pllInOneLook]: {
    cube: { state: EDGES_PLACED },
    isResult: true,
    outcome: 'You can name a PLL case at a glance.',
    purpose: 'shows how to tell all PLL cases apart',
  },
  [FULL_CFOP_LESSON_IDS.sevenCrosses]: ollCases(
    "R U R' U R U2 R'",
    'the OLL cases with a yellow cross',
  ),
  [FULL_CFOP_LESSON_IDS.tAndC]: ollCases("R U R' U' R' F R F'", 'the T and C shapes of OLL'),
  [FULL_CFOP_LESSON_IDS.knights]: ollCases("F U R U' R2 F' R U R U' R'", 'the four knights of OLL'),
  [FULL_CFOP_LESSON_IDS.lines]: ollCases("F U R U' R' U R U' R' F'", 'the four lines of OLL'),
  [FULL_CFOP_LESSON_IDS.bigLightning]: ollCases(
    "R' F R U R' U' F' U R",
    'big lightning and the cases with four yellow corners',
  ),
  [FULL_CFOP_LESSON_IDS.squaresAndLightning]: ollCases(
    "r U2 R' U' R U' r'",
    'the squares and small lightning of OLL',
  ),
  [FULL_CFOP_LESSON_IDS.fishAndW]: ollCases(
    "R U R' U' R' F R2 U R' U' F'",
    'the fish and the W shapes of OLL',
  ),
  [FULL_CFOP_LESSON_IDS.pShapes]: ollCases("R' U' F U R U' R' F' R", 'the P shapes of OLL'),
  [FULL_CFOP_LESSON_IDS.lShapes]: ollCases("F R U R' U' R U R' U' F'", 'the L shapes of OLL'),
  [FULL_CFOP_LESSON_IDS.awkwardShapes]: ollCases(
    "R U R' U R U2 R' F R U R' U' F'",
    'the awkward shapes of OLL',
  ),
  [FULL_CFOP_LESSON_IDS.dots]: ollCases("F R U R' U' F' f R U R' U' f'", 'the eight dots of OLL'),
  [FULL_CFOP_LESSON_IDS.lastLayerInTwoLooks]: {
    cube: { state: EDGES_PLACED },
    isResult: true,
    outcome: 'You can solve the last layer with two sequences.',
    purpose: 'puts OLL and PLL together',
  },
};
