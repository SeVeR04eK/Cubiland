import { queryOptions } from '@tanstack/react-query';

import type { CubeToScramble, Penalty } from '@/features/solving';
import { apiRequest } from '@/services/api';

import type { Person } from './leaderboardApi';

export interface CompetitionSolve {
  /** The measured time. The penalty is kept beside it and never added to it. */
  duration_ms: number;
  penalty: Penalty;
}

export interface CompetitionResult {
  /** Those with the same average and best time share a place. */
  place: number;
  /** Null for a DNF. */
  average_ms: number | null;
  /** Null without a solve that is not a DNF. */
  best_ms: number | null;
  solves: CompetitionSolve[];
  person: Person;
}

interface CompetitionResults {
  /** The Monday that it begins with, such as "2026-12-21". */
  week: string;
  ends_at: string;
  is_running: boolean;
  /** Whether there is no competition before it. */
  is_first: boolean;
  items: CompetitionResult[];
}

export interface OwnCompetition {
  week: string;
  ends_at: string;
  solves: CompetitionSolve[];
  /** The cube to solve now. Null once all are solved. */
  next_cube: CubeToScramble | null;
  /** Null for a DNF, and before the last solve. */
  average_ms: number | null;
  is_visible: boolean;
  /** Null before the last solve, and while others do not see the profile. */
  place: number | null;
}

export const COMPETITION_SOLVES = 5;

/** Of this week without a week. */
export const competitionResultsQuery = (week?: string) =>
  queryOptions({
    queryKey: ['competition', 'results', week ?? 'now'],
    queryFn: ({ signal }) =>
      apiRequest<CompetitionResults>(
        `/competition/results${week ? `?${new URLSearchParams({ week })}` : ''}`,
        { signal },
      ),
    staleTime: 0,
  });

export const ownCompetitionQuery = () =>
  queryOptions({
    queryKey: ['competition', 'me'],
    queryFn: ({ signal }) => apiRequest<OwnCompetition>('/competition/me', { signal }),
    staleTime: 0,
  });

/** Sending the same solve again changes nothing. */
export const saveCompetitionSolve = (
  solve: CompetitionSolve & { week: string; number: number },
): Promise<OwnCompetition> =>
  apiRequest('/competition/me/solves', { method: 'POST', body: { ...solve } });
