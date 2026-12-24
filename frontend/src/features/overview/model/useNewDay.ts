import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { learningStreakQuery } from '@/features/learning';
import { solvesTodayQuery } from '@/features/solving';
import { useToday } from '@/shared/lib/useToday';

/** Loads what belongs to today again when a new day begins, while the page stays open. */
export function useNewDay(): void {
  const queryClient = useQueryClient();
  const today = useToday();
  const loadedOn = useRef(today);

  useEffect(() => {
    if (loadedOn.current === today) return;
    loadedOn.current = today;
    for (const { queryKey } of [learningStreakQuery(), solvesTodayQuery()]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  }, [queryClient, today]);
}
