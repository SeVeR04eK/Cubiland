import { algorithmWithId, cubeOf } from '@/features/algorithms';
import { BEGINNER_COURSE_ID, LESSON_IDS, lessonGuide, lessonPath } from '@/features/learning';
import { CASE_EXAMPLES, CASES, type CasesLocationState, drillPath } from '@/features/practice';
import type { StartingPoint } from '@/features/settings';
import { SOLVED_CUBE } from '@/shared/lib/cubeState';
import type { CubePose } from '@/shared/ui';

interface StepLink {
  to: string;
  label: string;
  /** Router state for the page that it opens. */
  state?: CasesLocationState;
}

/** What Cubiland shows first to someone who solves a cube this fast. */
export interface FirstStep {
  title: string;
  text: string;
  link: StepLink;
  cube: CubePose;
  /** Stands beside it. */
  timer: { title: string; text: string };
}

export interface Answer {
  value: Exclude<StartingPoint, 'SKIPPED'>;
  /** Its part of the address. */
  slug: string;
  /** The time on the clock. Without one, the answer shows a scrambled cube. */
  time?: string;
  title: string;
  text: string;
  /** Left out for those who go straight to the timer. */
  step?: FirstStep;
}

const FIVE_SOLVES = {
  title: 'Time five solves',
  text: 'They give you a first average. It shows how far you get later.',
};

/** The answers to "How fast do you solve a cube?", from no solve to the fastest. */
export const ANSWERS: readonly [Answer, ...Answer[]] = [
  {
    value: 'CANNOT_SOLVE',
    slug: 'first-solve',
    title: 'I can’t solve it yet',
    text: 'Start with lesson 1. You only need a cube.',
    step: {
      title: 'Grab your cube',
      text: 'Lesson 1 teaches the letters that every sequence of moves is written in.',
      link: { to: lessonPath(BEGINNER_COURSE_ID, LESSON_IDS.notation), label: 'Start lesson 1' },
      cube: lessonGuide(LESSON_IDS.notation).cube,
      timer: {
        title: 'Already have one mixed up?',
        text: 'Time a solve, even a slow one. It shows how far you get later.',
      },
    },
  },
  {
    value: 'ONE_MINUTE',
    slug: 'one-minute',
    time: '1:00',
    title: 'In about a minute',
    text: 'Time your solves and learn your first PLL cases.',
    step: {
      title: 'Your first PLL cases',
      text: 'Begin with the four that only move edges. Their sequences are among the shortest.',
      link: { to: '/algorithms', label: 'See the PLL cases' },
      cube: { state: cubeOf(algorithmWithId('pll-ua')!) },
      timer: FIVE_SOLVES,
    },
  },
  {
    value: 'THIRTY_SECONDS',
    slug: '30-seconds',
    time: '0:30',
    title: 'In 30 seconds',
    text: 'Drill all 21 PLL cases, then OLL.',
    step: {
      title: 'Name all 21 PLL cases',
      text: 'Ten questions at a time, until you know each case at a glance. OLL comes next.',
      link: {
        to: drillPath('name-the-case', 'run'),
        label: 'Start ten questions',
        state: { cases: CASES.PLL.map(({ id }) => id) },
      },
      cube: { state: CASE_EXAMPLES.PLL },
      timer: FIVE_SOLVES,
    },
  },
  {
    value: 'TWENTY_SECONDS',
    slug: '20-seconds',
    time: '0:20',
    title: 'In 20 seconds',
    text: 'Complete OLL and watch your long averages.',
    step: {
      title: 'Complete your OLL',
      text: 'All 57 cases are sorted by the shape that is already yellow.',
      link: { to: '/algorithms/oll', label: 'See the OLL cases' },
      cube: { state: CASE_EXAMPLES.OLL },
      timer: {
        title: 'Watch your long averages',
        text: 'An average of 50 or 100 says more than one good solve.',
      },
    },
  },
  {
    value: 'TWELVE_SECONDS',
    slug: '12-seconds',
    time: '0:12',
    title: 'In 12 seconds or less',
    text: 'Go straight to the timer and your statistics.',
  },
];

/** Where an answer leads. */
export const answerPath = ({ slug, step }: Answer) => (step ? `/welcome/${slug}` : '/timer');

/** What the overview leads with in place of the first lesson, for those who can solve a cube. */
export function stepInsteadOfLesson(
  point: StartingPoint | null | undefined,
): Omit<FirstStep, 'timer'> | undefined {
  if (point === 'CANNOT_SOLVE') return undefined;
  if (point === 'TWELVE_SECONDS') {
    return {
      title: 'Ready for a solve?',
      text: 'A scramble is waiting. Every solve goes into your statistics.',
      link: { to: '/timer', label: 'Time a solve' },
      cube: { state: SOLVED_CUBE },
    };
  }
  return ANSWERS.find(({ value }) => value === point)?.step;
}
