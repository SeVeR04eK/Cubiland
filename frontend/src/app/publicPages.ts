// Not from the index files of the features, because the build loads this file, and it has no browser.
import { type Algorithm, ALGORITHMS } from '@/features/algorithms/lib/algorithms';
import { summaryOf, titleOf } from '@/features/algorithms/lib/describe';
import { casePath, LIST_PATHS } from '@/features/algorithms/lib/paths';
import {
  ADVANCED_F2L_COURSE_ID,
  BEGINNER_COURSE_ID,
  CFOP_COURSE_ID,
  FINGER_TRICKS_COURSE_ID,
  FULL_CFOP_COURSE_ID,
} from '@/features/learning/lib/lessonCubes';
import { fullTitle } from '@/shared/lib/usePageTitle';

export interface PublicPage {
  path: string;
  /** As in the browser tab. */
  title: string;
  /** What search engines and link previews show below the title. */
  description: string;
}

function describeCase(algorithm: Algorithm): string {
  const { set, name, nickname, moves } = algorithm;
  const what =
    set === 'PLL'
      ? `${name} perm: ${moves}. ${summaryOf(algorithm)}.`
      : `${name}${nickname ? `, also called ${nickname}` : ''}: ${moves}.`;
  return `${what} How to spot the case, and how to remember the moves.`;
}

const PAGES: PublicPage[] = [
  {
    path: '/courses',
    title: 'Learn',
    description:
      'Free lessons for the 3×3×3 cube. Each one solves one more part, from the first turn to a full solve.',
  },
  {
    path: `/courses/${BEGINNER_COURSE_ID}`,
    title: 'Beginner 3×3×3',
    description:
      'Nine free lessons with the layer-by-layer method, from the white cross to your first full solve.',
  },
  {
    path: `/courses/${CFOP_COURSE_ID}`,
    title: 'CFOP',
    description:
      'Thirteen free lessons on the method most fast solvers use: a planned cross, the first two layers in pairs, and the last layer in four short steps.',
  },
  {
    path: `/courses/${FULL_CFOP_COURSE_ID}`,
    title: 'Full CFOP',
    description:
      'Twenty free lessons on all 21 PLL and 57 OLL cases, in groups that look alike, with a picture and the moves of each.',
  },
  {
    path: `/courses/${ADVANCED_F2L_COURSE_ID}`,
    title: 'Advanced F2L',
    description:
      'Nine free lessons on the first two layers of the cube: use all four slots, save moves with an empty one, and find the next pair in time.',
  },
  {
    path: `/courses/${FINGER_TRICKS_COURSE_ID}`,
    title: 'Finger tricks',
    description:
      'Six free lessons on how to hold a cube and which finger turns each layer, with a sequence to repeat for every one.',
  },
  {
    path: LIST_PATHS.PLL,
    title: 'PLL algorithms',
    description:
      'All 21 PLL cases for the last layer of the cube, each with a picture, its moves in short groups, and how to spot it.',
  },
  {
    path: LIST_PATHS.OLL,
    title: 'OLL algorithms',
    description:
      'All 57 OLL cases for the last layer of the cube, each with a picture, its moves in short groups, and how to spot it.',
  },
  {
    path: LIST_PATHS.F2L,
    title: 'F2L algorithms',
    description:
      'All 41 F2L cases for the first two layers of the cube, each with a picture, its moves in short groups, and how to spot it.',
  },
  ...ALGORITHMS.map((algorithm) => ({
    path: casePath(algorithm),
    title: titleOf(algorithm),
    description: describeCase(algorithm),
  })),
  {
    path: '/practice',
    title: 'Practice',
    description:
      'Drills for the cube: name last-layer cases, repeat one algorithm against the clock, plan the white cross, and solve without stopping.',
  },
  {
    path: '/timer',
    title: 'Timer',
    description:
      'A timer for the 3×3×3 cube with scrambles, inspection, averages and sessions. You can use it without an account.',
  },
  {
    path: '/community',
    title: 'Leaderboards',
    description:
      'The fastest single solves and averages on the 3×3×3 cube, and the most stars, of everyone on Cubiland with a public profile.',
  },
  {
    path: '/community/competition',
    title: 'Weekly competition',
    description:
      'Five solves of the 3×3×3 cube every week, with the same five scrambles for everyone. The average counts, and the results are open to all.',
  },
  {
    path: '/community/challenges',
    title: 'Weekly challenges',
    description:
      'Three new tasks for the 3×3×3 cube every week, the same for everyone: solves to save, algorithms to time and drills to finish.',
  },
  {
    path: '/community/news',
    title: 'News',
    description:
      'What happens in speedcubing: records, competitions and events, each with its source, and what is new on Cubiland.',
  },
  {
    path: '/privacy',
    title: 'Privacy',
    description:
      'What Cubiland stores about the people who use it, who else gets data, how long it is kept, and how to delete it.',
  },
  {
    path: '/rules',
    title: 'Community rules',
    description:
      'What applies on public profiles and wherever else cubers see each other on Cubiland, and what happens when someone breaks a rule.',
  },
];

/**
 * The pages for visitors, except the start page, which `index.html` describes.
 * The build writes an HTML file for each, because link previews and some search
 * engines do not run the app (`vite/publicPages.ts`).
 */
export const PUBLIC_PAGES: readonly PublicPage[] = PAGES.map((page) => ({
  ...page,
  title: fullTitle(page.title),
}));
