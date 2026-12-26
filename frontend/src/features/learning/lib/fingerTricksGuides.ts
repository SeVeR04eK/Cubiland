import type { CubePose } from '@/shared/ui';

import { EDGES_PLACED, FINGER_TRICKS_LESSON_IDS } from './lessonCubes';
import type { LessonGuide } from './lessonGuides';

/** A solved cube in the middle of the turn that the lesson is about. */
const turning = (
  move: string,
): { cube: CubePose; isResult: boolean; start: LessonGuide['start'] } => ({
  cube: { state: EDGES_PLACED, move, progress: 30 / 90 },
  isResult: false,
  start: EDGES_PLACED,
});

/** What the pages show for the lessons about finger tricks, which begin with a solved cube. */
export const FINGER_TRICKS_GUIDES: Record<string, LessonGuide> = {
  [FINGER_TRICKS_LESSON_IDS.holdTheCube]: {
    ...turning('R'),
    outcome: 'You have a grip for almost every turn.',
    purpose: 'shows you a grip for almost every turn',
  },
  [FINGER_TRICKS_LESSON_IDS.topLayer]: {
    ...turning('U'),
    outcome: 'You can turn the top with one finger.',
    purpose: 'turns the top with one finger',
  },
  [FINGER_TRICKS_LESSON_IDS.front]: {
    ...turning('F'),
    outcome: 'You can turn the front without letting go.',
    purpose: 'turns the front without letting go',
  },
  [FINGER_TRICKS_LESSON_IDS.wideTurnsAndM]: {
    ...turning("M'"),
    outcome: 'You can turn two layers and the middle.',
    purpose: 'turns two layers and the middle',
  },
  [FINGER_TRICKS_LESSON_IDS.bottomLayer]: {
    ...turning('D'),
    outcome: 'You can turn the bottom with one finger.',
    purpose: 'turns the bottom with one finger',
  },
  [FINGER_TRICKS_LESSON_IDS.evenlyNotFast]: {
    cube: { state: EDGES_PLACED },
    isResult: false,
    outcome: 'You can do a sequence in one flow.',
    purpose: 'joins the turns of a sequence',
  },
};
