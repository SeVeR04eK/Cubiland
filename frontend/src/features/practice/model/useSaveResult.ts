import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { refreshAttempts, saveAttempts } from '@/features/algorithms';
import { useAuthStore } from '@/features/identity';

import { saveDrillResult, showSavedResult } from '../api/practiceApi';
import type { FinishedDrill, TimedAttempt } from './finishedDrill';

/** The times of an algorithm go first, so that a saved result always has all of them. */
async function saveDrill({ userId, result, attempts }: FinishedDrill) {
  if (result.drill === 'ONE_ALGORITHM' && result.case_id) {
    await saveAttempts(
      result.case_id,
      (attempts as TimedAttempt[]).map(({ id, timeMs, performedAt }) => ({
        id,
        duration_ms: timeMs,
        performed_at: performedAt,
      })),
    );
    // The result would go to the account that is signed in by now.
    if (useAuthStore.getState().user?.id !== userId) {
      throw new Error('Another user has signed in while the times were being saved.');
    }
  }
  return saveDrillResult(result);
}

/**
 * Saves the result of a drill when its page opens. After a reload it is sent
 * again, which does not store it twice, so a result that was not saved the
 * first time gets another chance.
 */
export function useSaveResult(finished: FinishedDrill) {
  const { userId, result } = finished;
  const queryClient = useQueryClient();
  // Someone else may have signed in since, and the page is still in the history.
  const isOwn = useAuthStore((state) => userId !== null && state.user?.id === userId);
  // Until a later attempt succeeds, also while that is under way.
  const [hasFailed, setHasFailed] = useState(false);
  const { mutate, isPending } = useMutation({
    mutationFn: saveDrill,
    onSuccess: (saved) => {
      setHasFailed(false);
      showSavedResult(queryClient, saved);
      if (result.drill === 'ONE_ALGORITHM') refreshAttempts(queryClient);
    },
    onError: () => setHasFailed(true),
  });

  useEffect(() => {
    if (isOwn) mutate(finished);
  }, [isOwn, mutate, finished]);

  return {
    isSaving: isPending,
    hasFailed: isOwn && hasFailed,
    save: () => {
      if (isOwn) mutate(finished);
    },
  };
}
