import { queryOptions } from '@tanstack/react-query';

import type { EarnedPattern } from '@/features/progression';
import type { Metric } from '@/features/solving';
import { apiRequest } from '@/services/api';

/** What others see of a user. */
export interface PublicProfile {
  username: string;
  display_name: string;
  avatar_media_id: string | null;
  bio: string | null;
  created_at: string;
  solve_count: number;
  /** Only those that there are enough solves for. */
  best_times: { metric: Metric; time_ms: number }[];
  stars: number;
  level: number;
  /** The earliest first. */
  achievements: EarnedPattern[];
}

const personPath = (username: string) => `/people/${encodeURIComponent(username)}`;

/** Usernames are the same in capitals and in small letters. */
export const personQuery = (username: string) =>
  queryOptions({
    queryKey: ['people', 'public', username.toLowerCase()],
    queryFn: ({ signal }) => apiRequest<PublicProfile>(personPath(username), { signal }),
  });

/** The user's own profile as others would see it, also while they do not. */
export const ownPublicProfileQuery = () =>
  queryOptions({
    queryKey: ['people', 'me'],
    queryFn: ({ signal }) => apiRequest<PublicProfile>('/people/me', { signal }),
    // Every solve can change it.
    staleTime: 0,
  });

export const reportPerson = (username: string, text: string) =>
  apiRequest<void>(`${personPath(username)}/report`, { method: 'POST', body: { text } });
