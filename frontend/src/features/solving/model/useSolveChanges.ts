import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { ApiError } from '@/services/api';
import { toast } from '@/shared/ui';

import { forgetSolve, showChangedSolve } from '../api/queries';
import { updatePenalty } from '../api/solvingApi';
import type { Penalty, Solve } from '../api/types';
import { deleteSolve, restoreSolve } from './deleteSolve';
import { changeUnsavedSolve } from './unsavedSolves';

/** Corrects and deletes saved solves. A new penalty is shown at once. */
export function useSolveChanges() {
  const queryClient = useQueryClient();
  /** The penalties that the API does not have yet, by solve. */
  const [penalties, setPenalties] = useState<ReadonlyMap<string, Penalty>>(new Map());

  /** Unless the user has chosen another one meanwhile. */
  const settle = (id: string, penalty: Penalty) =>
    setPenalties((current) =>
      current.get(id) === penalty
        ? new Map([...current].filter(([solveId]) => solveId !== id))
        : current,
    );

  const change = useMutation({
    // Several changes in a row arrive in their order.
    scope: { id: 'solve-penalty' },
    mutationFn: ({ solve, penalty }: { solve: Solve; penalty: Penalty }) =>
      updatePenalty(solve.id, penalty),
    onSuccess: (changed) => {
      changeUnsavedSolve(changed.id, { penalty: changed.penalty });
      showChangedSolve(queryClient, changed);
      settle(changed.id, changed.penalty);
    },
    onError: (error, { solve, penalty }) => {
      // Deleted meanwhile, for example in another tab.
      if (error instanceof ApiError && error.status === 404) forgetSolve(queryClient, solve);
      else toast.error('The penalty could not be changed');
      settle(solve.id, penalty);
    },
  });

  async function undo(solve: Solve) {
    try {
      await restoreSolve(queryClient, solve);
    } catch {
      toast.error('The solve could not be restored', {
        action: { label: 'Try again', onSelect: () => void undo(solve) },
      });
    }
  }

  return {
    /** The solve with the penalty that the user has just chosen. */
    withChanges: (solve: Solve): Solve => {
      const penalty = penalties.get(solve.id);
      return penalty === undefined ? solve : { ...solve, penalty };
    },
    setPenalty: (solve: Solve, penalty: Penalty) => {
      setPenalties((current) => new Map(current).set(solve.id, penalty));
      change.mutate({ solve, penalty });
    },
    /** Rejects when that failed. Afterwards a message offers to bring it back. */
    remove: async (solve: Solve) => {
      await deleteSolve(queryClient, solve);
      toast.success('Solve deleted', {
        action: { label: 'Undo', onSelect: () => void undo(solve) },
      });
    },
  };
}
