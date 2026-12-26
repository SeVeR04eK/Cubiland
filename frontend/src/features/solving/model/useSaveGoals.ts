import { useMutation, useQueryClient } from '@tanstack/react-query';

import { goalsQuery, saveGoal } from '../api/goalsApi';
import type { GoalKind } from '../api/types';

/** A goal to set, or without a target one to remove. */
export interface GoalChange {
  kind: GoalKind;
  target: number | undefined;
}

export function useSaveGoals() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (changes: GoalChange[]) => {
      for (const { kind, target } of changes) await saveGoal(kind, target);
    },
    // Also after a failure, which can come after some of them were saved.
    onSettled: () => queryClient.invalidateQueries({ queryKey: goalsQuery().queryKey }),
  });
}
