import { t } from '@lingui/core/macro';

import {
  ADVANCED_F2L_LESSON_IDS,
  CFOP_LESSON_IDS,
  type CourseEntry,
  FULL_CFOP_LESSON_IDS,
  LESSON_IDS,
  lessonPath,
} from '@/features/learning';
import { drillPath } from '@/features/practice';

export interface Exercise {
  /** The lesson that it repeats, whose cube stands beside it. */
  lessonId: string;
  title: string;
  text: string;
  link: { to: string; label: string };
}

/**
 * What the lessons are good for once more: as a drill, with a scramble, or as
 * the lesson describes it. The last lesson of the last course comes first.
 */
const EXERCISES = [
  {
    lessonId: ADVANCED_F2L_LESSON_IDS.allFourSlots,
    title: t`Five solves with one turn of the cube`,
    text: t`Turn the whole cube only once, after the cross.`,
    link: { to: '/timer', label: t`Get a scramble` },
  },
  {
    lessonId: FULL_CFOP_LESSON_IDS.pllInOneLook,
    title: t`Ten PLL cases by name`,
    text: t`Say the name before you look at the answers.`,
    link: { to: drillPath('name-the-case'), label: t`Open the drill` },
  },
  {
    lessonId: FULL_CFOP_LESSON_IDS.edgesOnly,
    title: t`Your slowest cases`,
    text: t`Ten times against the clock. It needs the times of a few cases first.`,
    link: { to: drillPath('slowest-cases'), label: t`Open the drill` },
  },
  {
    lessonId: CFOP_LESSON_IDS.cfopSolve,
    title: t`Five solves with CFOP`,
    text: t`Their average shows more than a single good one.`,
    link: { to: '/timer', label: t`Open the timer` },
  },
  {
    lessonId: CFOP_LESSON_IDS.yellowFace,
    title: t`The seven yellow crosses`,
    text: t`Ten times each case that you are learning, until you no longer have to think.`,
    link: { to: drillPath('one-algorithm'), label: t`Open the drill` },
  },
  {
    lessonId: CFOP_LESSON_IDS.lookAhead,
    title: t`One solve without a stop`,
    text: t`Turn so slowly that you always see the next pair in time.`,
    link: { to: drillPath('slow-solve'), label: t`Open the drill` },
  },
  {
    lessonId: CFOP_LESSON_IDS.makeAPair,
    title: t`Two layers in pairs, three times`,
    text: t`Find both pieces of a pair before you turn anything.`,
    link: { to: '/timer', label: t`Get a scramble` },
  },
  {
    lessonId: CFOP_LESSON_IDS.planTheCross,
    title: t`Three planned crosses`,
    text: t`Look first, then build the cross without looking for the next edge.`,
    link: { to: drillPath('white-cross'), label: t`Open the drill` },
  },
  {
    lessonId: LESSON_IDS.fullSolve,
    title: t`One whole solve`,
    text: t`From a fresh scramble to a solved cube, without looking at the steps.`,
    link: { to: '/timer', label: t`Open the timer` },
  },
  {
    lessonId: LESSON_IDS.yellowFace,
    title: t`The yellow face, three times`,
    text: t`First the cross, then the corners. Count the yellow corners before each round.`,
    link: { to: '/timer', label: t`Get a scramble` },
  },
  {
    lessonId: LESSON_IDS.secondLayer,
    title: t`Two layers, three times`,
    text: t`At the end, only the top layer should still be mixed.`,
    link: { to: '/timer', label: t`Get a scramble` },
  },
  {
    lessonId: LESSON_IDS.firstLayerCorners,
    title: t`The first layer, three times`,
    text: t`Every side should end with a full row that matches its centre.`,
    link: { to: '/timer', label: t`Get a scramble` },
  },
  {
    lessonId: LESSON_IDS.whiteCross,
    title: t`White cross, three times`,
    text: t`Three fresh scrambles, without looking at the steps.`,
    link: { to: drillPath('white-cross'), label: t`Open the drill` },
  },
  {
    lessonId: LESSON_IDS.notation,
    title: t`R U R' U', six times`,
    text: t`Start with a solved cube. If every turn was right, it is solved again.`,
  },
];

/** Room for the latest ones. */
const SHOWN = 3;

/** Exercises from the last lessons that the user has at least started. */
export function exercisesFrom(entries: readonly CourseEntry[]): Exercise[] {
  return EXERCISES.flatMap(({ link, ...exercise }) => {
    const entry = entries.find(
      ({ progress, isClosed }) =>
        !isClosed &&
        progress?.lessons.some(
          ({ lesson_id, status }) => lesson_id === exercise.lessonId && status !== 'NOT_STARTED',
        ),
    );
    if (!entry) return [];
    const lesson = {
      to: lessonPath(entry.course.id, exercise.lessonId),
      label: t`Open the lesson`,
    };
    return [{ ...exercise, link: link ?? lesson }];
  }).slice(0, SHOWN);
}
