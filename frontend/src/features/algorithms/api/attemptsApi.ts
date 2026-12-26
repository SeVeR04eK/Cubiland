import type { QueryClient } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

/** One time in which the moves of a case were done. */
export interface NewAttempt {
  /** Chosen here, so that an attempt can be sent again without being stored twice. */
  id: string;
  caseId: string;
  duration_ms: number;
  performed_at: string;
}

/** Begins the key of every query about attempts. */
export const ATTEMPTS_KEY = ['algorithms', 'attempts'] as const;

/** Saves attempts. Those that are stored already stay as they are. */
export async function saveAttempts(attempts: readonly NewAttempt[]): Promise<void> {
  await Promise.all(
    attempts.map(({ caseId, ...attempt }) =>
      apiRequest(`/algorithms/${caseId}/attempts`, { method: 'POST', body: attempt }),
    ),
  );
}

/** Asks again for what is on the screen about attempts, and later for the rest. */
export function refreshAttempts(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: ATTEMPTS_KEY });
}
