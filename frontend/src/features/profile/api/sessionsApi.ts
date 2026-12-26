import { queryOptions } from '@tanstack/react-query';

import { ApiError, apiRequest } from '@/services/api';

/** One place where the user is signed in. */
export interface Session {
  id: string;
  /** Null when the browser did not say it. */
  browser: string | null;
  system: string | null;
  last_used_at: string;
  is_current: boolean;
}

/** Signing out empties the cache, so the key needs no user. */
export const sessionsQuery = () =>
  queryOptions({
    queryKey: ['sessions'],
    queryFn: ({ signal }) => apiRequest<Session[]>('/auth/sessions', { signal }),
  });

export async function endSession(id: string): Promise<void> {
  try {
    await apiRequest(`/auth/sessions/${id}`, { method: 'DELETE' });
  } catch (error) {
    // It has ended meanwhile, which is what the user asked for.
    if (!(error instanceof ApiError && error.status === 404)) throw error;
  }
}
