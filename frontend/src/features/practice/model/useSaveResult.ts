import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { useAuthStore } from '@/features/identity';

import { saveDrillResult, showSavedResult } from '../api/practiceApi';
import type { FinishedDrill } from './finishedDrill';

/**
 * Saves the result of a drill when its page opens. After a reload it is sent
 * again, which does not store it twice, so a result that was not saved the
 * first time gets another chance.
 */
export function useSaveResult({ userId, result }: FinishedDrill) {
  const queryClient = useQueryClient();
  // Someone else may have signed in since, and the page is still in the history.
  const isOwn = useAuthStore((state) => userId !== null && state.user?.id === userId);
  // Until a later attempt succeeds, also while that is under way.
  const [hasFailed, setHasFailed] = useState(false);
  const { mutate, isPending } = useMutation({
    mutationFn: saveDrillResult,
    onSuccess: (saved) => {
      setHasFailed(false);
      showSavedResult(queryClient, saved);
    },
    onError: () => setHasFailed(true),
  });

  useEffect(() => {
    if (isOwn) mutate(result);
  }, [isOwn, mutate, result]);

  return {
    isSaving: isPending,
    hasFailed: isOwn && hasFailed,
    save: () => {
      if (isOwn) mutate(result);
    },
  };
}
