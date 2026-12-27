import { ph, t } from '@lingui/core/macro';

import { ALGORITHMS, cubeOf, type LastLayerSet } from '@/features/algorithms';
import { BEGINNER_LESSONS, LESSON_IDS, lessonGuide } from '@/features/learning';
import type { Decimals } from '@/features/solving';
import { type CubeState, cubeStateFromMoves } from '@/shared/lib/cubeState';
import type { CubePose } from '@/shared/ui';

import type { DrillName, NewDrillResult } from '../api/types';
import { caseOf, caseOnCube } from './questions';
import { inWords } from './timesTexts';

/** The values of a result that say how it went. */
export type Outcome = Pick<NewDrillResult, 'attempt_count'> & {
  case_id?: string | null;
  success_count?: number | null;
  average_ms?: number | null;
};

export interface Drill {
  name: DrillName;
  /** Its part of the address. */
  slug: string;
  title: string;
  /** What it is for, in the list of drills. */
  text: string;
  /** The same where there is little room. */
  shortText: string;
  /** What will happen, beside the button that starts it. */
  details: string;
  start: string;
  cube: CubePose;
  /** Stands in place of the last result until there is one. */
  untried: string;
  outcome: (result: Outcome, decimals: Decimals) => string;
}

/** The first two layers are half done, and the right side is on its way. */
const DURING_A_SOLVE: CubePose = {
  state: cubeStateFromMoves("R U' R' U F' U2 F U R U' R'"),
  move: 'R',
  progress: 0.4,
};

/** A case of each set, as "Name the case" shows it. */
export const CASE_EXAMPLES: Record<LastLayerSet, CubeState> = {
  PLL: caseOnCube(caseOf('pll-t')!, 0, 1),
  OLL: caseOnCube(caseOf('oll-27')!, 0, 1, cubeOf(caseOf('pll-t')!)),
};

const WHITE_CROSS_LESSON = BEGINNER_LESSONS.findIndex(({ title }) => title === 'White cross') + 1;

/** The drills that can be done, in the order of the list. */
export const DRILLS: readonly [Drill, ...Drill[]] = [
  {
    name: 'NAME_THE_CASE',
    slug: 'name-the-case',
    title: t`Name the case`,
    text: t`A last-layer case appears. Say which one it is before you turn anything.`,
    shortText: t`Say which case it is before you turn anything.`,
    details: t`Ten questions from the cases you pick. Colours and angle change every time.`,
    start: t`Start ten questions`,
    cube: { state: CASE_EXAMPLES.PLL },
    untried: t`Not tried yet`,
    outcome: ({ success_count, attempt_count }) =>
      t`${ph({ right: success_count ?? 0 })} of ${ph({ all: attempt_count })} right`,
  },
  {
    name: 'ONE_ALGORITHM',
    slug: 'one-algorithm',
    title: t`One algorithm, ten times`,
    text: t`Repeat a single sequence against the clock until your hands know it.`,
    shortText: t`Repeat one sequence until your hands know it.`,
    details: t`You need no scramble. Start with a solved cube and do the same moves ten times.`,
    start: t`Start ten times`,
    cube: { state: cubeOf(caseOf('pll-t')!) },
    untried: t`Not tried yet`,
    outcome: ({ case_id, average_ms }, decimals) => {
      const name = ALGORITHMS.find(({ id }) => id === case_id)?.name ?? t`One algorithm`;
      return t`${name} in ${ph({ time: inWords(average_ms ?? 0, decimals) })}`;
    },
  },
  {
    name: 'SLOWEST_CASES',
    slug: 'slowest-cases',
    title: t`Your slowest cases`,
    text: t`Repeat the algorithms that cost you the most time, one after the other.`,
    shortText: t`Repeat the algorithms that cost you the most time.`,
    details: t`Ten times against the clock, with another case each time. Only the moves count, so the cube can look like anything.`,
    start: t`Start ten times`,
    cube: { state: cubeOf(caseOf('pll-ga')!) },
    untried: t`Not tried yet`,
    outcome: ({ average_ms }, decimals) =>
      t`${ph({ time: inWords(average_ms ?? 0, decimals) })} on average`,
  },
  {
    name: 'WHITE_CROSS',
    slug: 'white-cross',
    title: t`White cross`,
    text: t`Plan the cross on a fresh scramble, then build it in one go.`,
    shortText: t`Plan the cross on a fresh scramble, then build it.`,
    details: t`Three fresh scrambles without a clock. Take as long as you like before the first turn.`,
    start: t`Start three scrambles`,
    cube: lessonGuide(LESSON_IDS.whiteCross).cube,
    untried: t`From lesson ${WHITE_CROSS_LESSON}`,
    outcome: ({ success_count, attempt_count }) =>
      t`${ph({ done: success_count ?? 0 })} of ${ph({ all: attempt_count })} in one go`,
  },
  {
    name: 'SLOW_SOLVE',
    slug: 'slow-solve',
    title: t`Slow solve`,
    text: t`Solve without a visible clock and without stopping. Look ahead, not down.`,
    shortText: t`Solve without a clock and without stopping.`,
    details: t`One solve, so slow that your hands never wait. You see the time only when the cube is solved.`,
    start: t`Start a slow solve`,
    cube: DURING_A_SOLVE,
    untried: t`Not tried yet`,
    outcome: ({ success_count, average_ms }, decimals) => {
      const time = inWords(average_ms ?? 0, decimals);
      return success_count ? t`${time} without a stop` : t`${time} with stops`;
    },
  },
];

/** Drills with times of algorithms, which are also saved one by one with their cases. */
export const TIMED_DRILLS: readonly DrillName[] = ['ONE_ALGORITHM', 'SLOWEST_CASES'];

export const drillOf = (slug: string | undefined) => DRILLS.find((drill) => drill.slug === slug);

/** Where a drill is chosen, done, or looked back at. */
export function drillPath(slug: string, part?: 'run' | 'result'): string {
  return `/practice/${slug}${part ? `/${part}` : ''}`;
}
