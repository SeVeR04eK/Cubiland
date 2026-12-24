import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { learningStreakQuery } from '@/features/learning';
import { localDay, solvesTodayQuery } from '@/features/solving';

/** Loads what belongs to today again at midnight, while the page stays open. */
export function useNewDay(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const waitForMidnight = () => {
      // One second late, because a timer that fires early would ask for the old day.
      const delay = Date.parse(localDay().to) - Date.now() + 1000;
      timer = setTimeout(() => {
        for (const { queryKey } of [learningStreakQuery(), solvesTodayQuery()]) {
          void queryClient.invalidateQueries({ queryKey });
        }
        waitForMidnight();
      }, delay);
    };
    waitForMidnight();
    return () => clearTimeout(timer);
  }, [queryClient]);
}
