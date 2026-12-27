import { t } from '@lingui/core/macro';

import type { Board } from '../api/leaderboardApi';

/** What users are compared by, and what is missing without a value. */
export const BOARDS: { board: Board; label: string; missing: string }[] = [
  { board: 'SINGLE', label: t`Single`, missing: t`Save a solve to get a place.` },
  { board: 'AO5', label: 'Ao5', missing: t`Save 5 solves in one session to get a place.` },
  { board: 'AO12', label: 'Ao12', missing: t`Save 12 solves in one session to get a place.` },
  { board: 'AO100', label: 'Ao100', missing: t`Save 100 solves in one session to get a place.` },
  { board: 'STARS', label: t`Stars`, missing: t`Your first achievement brings you a place.` },
];
