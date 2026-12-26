import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

export type Board = 'SINGLE' | 'AO5' | 'AO12' | 'AO100' | 'STARS';

/** What a list of users shows of each. */
export interface Person {
  username: string;
  display_name: string;
  avatar_media_id: string | null;
}

export interface RankedPerson {
  /** Those with the same value share a place. */
  place: number;
  /** In milliseconds, or in stars. */
  value: number;
  person: Person;
}

interface OwnPlace {
  /** Only those with a visible profile have a place. */
  is_visible: boolean;
  /** Null together with the value, without anything to rank. */
  place: number | null;
  value: number | null;
}

const path = (board: Board) => `/leaderboards/${board}`;

// Both are loaded again wherever they are shown, because every solve can change them.
export const leaderboardQuery = (board: Board) =>
  queryOptions({
    queryKey: ['leaderboards', board],
    queryFn: async ({ signal }) =>
      (await apiRequest<{ items: RankedPerson[] }>(path(board), { signal })).items,
    staleTime: 0,
  });

/** This also brings the user's own latest solves to the board. */
export const ownPlaceQuery = (board: Board) =>
  queryOptions({
    queryKey: ['leaderboards', board, 'me'],
    queryFn: ({ signal }) => apiRequest<OwnPlace>(`${path(board)}/me`, { signal }),
    staleTime: 0,
  });
