import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

export interface Challenge {
  kind: 'SOLVES' | 'SOLVE_DAYS' | 'ALGORITHMS' | 'CASES' | 'DRILLS';
  target: number;
}

export interface OwnChallenge extends Challenge {
  /** Can be more than the target. */
  current: number;
  completed_at: string | null;
  /** It needs Premium, which the user does not have. */
  is_locked: boolean;
}

interface Week<Item> {
  /** When the next challenges come. */
  ends_at: string;
  items: Item[];
}

/** The challenges of this week, which are the same for everyone. */
export const challengesQuery = () =>
  queryOptions({
    queryKey: ['challenges'],
    queryFn: ({ signal }) => apiRequest<Week<Challenge>>('/progression/challenges', { signal }),
    staleTime: 0,
  });

/** Loaded again wherever it is shown, because every solve and drill can change it. */
export const ownChallengesQuery = () =>
  queryOptions({
    queryKey: ['challenges', 'me'],
    queryFn: ({ signal }) =>
      apiRequest<Week<OwnChallenge> & { completed_count: number }>('/progression/challenges/me', {
        signal,
      }),
    staleTime: 0,
  });
