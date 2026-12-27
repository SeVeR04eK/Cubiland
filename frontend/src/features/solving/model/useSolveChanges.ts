import { t } from '@lingui/core/macro';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { ApiError } from '@/services/api';
import { toast } from '@/shared/ui';

import { offerUndo } from '../lib/offerUndo';

import { forgetSolve, showChangedSolve } from '../api/queries';
import { updateSolve } from '../api/solvingApi';
import type { Penalty, Solve, SolveNotes } from '../api/types';
import { deleteSolve, restoreSolve } from './deleteSolve';
import { changeUnsavedSolve } from './unsavedSolves';

interface PenaltyChange {
  solve: Solve;
  penalty: Penalty;
}

/** Several changes in a row arrive in their order, so that the last answer has all of them. */
const IN_ORDER = { id: 'solve-changes' };

/** Corrects and deletes saved solves. A new penalty is shown at once. */
export function useSolveChanges() {
  const queryClient = useQueryClient();
  /** The last change of each solve that the API does not have yet. */
  const [pending, setPending] = useState<ReadonlyMap<string, PenaltyChange>>(new Map());

  /** Unless there is a later change of the same solve, also to the same penalty. */
  const settle = (change: PenaltyChange) =>
    setPending((current) =>
      current.get(change.solve.id) === change
        ? new Map([...current].filter(([solveId]) => solveId !== change.solve.id))
        : current,
    );

  const change = useMutation({
    scope: IN_ORDER,
    mutationFn: ({ solve, penalty }: PenaltyChange) => updateSolve(solve.id, { penalty }),
    onSuccess: (changed, change) => {
      changeUnsavedSolve(changed.id, { penalty: changed.penalty });
      showChangedSolve(queryClient, changed);
      settle(change);
    },
    onError: (error, change) => {
      // Deleted meanwhile, for example in another tab.
      if (error instanceof ApiError && error.status === 404) forgetSolve(queryClient, change.solve);
      else toast.error(t`The penalty could not be changed`);
      settle(change);
    },
  });

  async function undo(solve: Solve) {
    try {
      await restoreSolve(queryClient, solve);
    } catch {
      toast.error(t`The solve could not be restored`, {
        action: { label: t`Try again`, onSelect: () => void undo(solve) },
      });
    }
  }

  return {
    /** The solve with the penalty that the user has just chosen. */
    withChanges: (solve: Solve): Solve => {
      const change = pending.get(solve.id);
      return change ? { ...solve, penalty: change.penalty } : solve;
    },
    setPenalty: (solve: Solve, penalty: Penalty) => {
      const next = { solve, penalty };
      setPending((current) => new Map(current).set(solve.id, next));
      change.mutate(next);
    },
    /** Rejects when that failed. Afterwards a message offers to bring it back. */
    remove: async (solve: Solve) => {
      await deleteSolve(queryClient, solve);
      offerUndo(() => void undo(solve));
    },
  };
}

/** Saves what the user has written about a saved solve. */
export function useSolveNotes() {
  const queryClient = useQueryClient();
  return useMutation({
    scope: IN_ORDER,
    mutationFn: ({ solve, notes }: { solve: Solve; notes: SolveNotes }) =>
      updateSolve(solve.id, notes),
    onSuccess: (changed) => showChangedSolve(queryClient, changed),
    onError: (error, { solve }) => {
      if (error instanceof ApiError && error.status === 404) forgetSolve(queryClient, solve);
    },
  });
}
