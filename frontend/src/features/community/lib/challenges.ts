import { plural, t } from '@lingui/core/macro';

import type { Challenge } from '../api/challengesApi';

interface Description {
  task: (target: number) => string;
  about: string;
  /** Where it is done. */
  to: string;
}

export const CHALLENGES: Record<Challenge['kind'], Description> = {
  SOLVES: {
    task: (target) => plural(target, { one: 'Save # solve', other: 'Save # solves' }),
    about: t`In any session. Typed and imported times count too.`,
    to: '/timer',
  },
  SOLVE_DAYS: {
    task: (target) => plural(target, { one: 'Solve on # day', other: 'Solve on # days' }),
    about: t`One solve a day is enough.`,
    to: '/timer',
  },
  ALGORITHMS: {
    task: (target) => plural(target, { one: 'Time # algorithm', other: 'Time # algorithms' }),
    about: t`One case can count several times.`,
    to: '/algorithms',
  },
  CASES: {
    task: (target) => plural(target, { one: 'Time # case', other: 'Time # different cases' }),
    about: t`From PLL, OLL and F2L, as you like.`,
    to: '/algorithms',
  },
  DRILLS: {
    task: (target) => plural(target, { one: 'Finish # drill', other: 'Finish # drills' }),
    about: t`Every drill counts, also the same one again.`,
    to: '/practice',
  },
};
