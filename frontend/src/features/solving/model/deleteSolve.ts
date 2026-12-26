import type { QueryClient } from '@tanstack/react-query';

import { ApiError } from '@/services/api';

import { forgetSolve, recentSolvesQuery, reloadSolves, showSavedSolve } from '../api/queries';
import { createSolve, deleteSolve as requestDeletion } from '../api/solvingApi';
import type { SolveNotes, TimedSolve } from '../api/types';
import {
  addUnsavedSolve,
  dropUnsavedSolve,
  saveUnsavedSolves,
  sessionIdOf,
  useUnsavedSolves,
} from './unsavedSolves';

/** Deletes a solve for good, also one that is still on its way to the API. */
export async function deleteSolve(queryClient: QueryClient, solve: TimedSolve): Promise<void> {
  const { id, session_id } = solve;
  const { solves, saving } = useUnsavedSolves.getState();
  const waiting = solves.find((item) => item.id === id);
  dropUnsavedSolve(id);
  // Its answer may still come, and then it is stored.
  if (waiting && saving) await saveUnsavedSolves(queryClient, waiting.user_id);
  try {
    await requestDeletion(id);
  } catch (error) {
    // It never arrived, or was deleted in another tab.
    if (!(error instanceof ApiError && error.status === 404)) {
      // It is still the user's, and goes on waiting.
      if (waiting) {
        addUnsavedSolve(waiting);
        void saveUnsavedSolves(queryClient, waiting.user_id);
      }
      throw error;
    }
  }
  // It ended before the sessions were loaded, so it is not known which list has it.
  if (session_id === null) {
    reloadSolves(queryClient);
    return;
  }
  const recent = queryClient.getQueryData(recentSolvesQuery(session_id).queryKey);
  // One that was dropped on its way was never counted in the lists.
  if (!waiting || recent?.items.some((item) => item.id === id)) {
    forgetSolve(queryClient, { id, session_id });
  }
}

/** Brings a deleted solve back as it was. */
export async function restoreSolve(
  queryClient: QueryClient,
  solve: TimedSolve & Partial<SolveNotes>,
): Promise<void> {
  const session_id = await sessionIdOf(queryClient, solve);
  showSavedSolve(queryClient, await createSolve({ ...solve, session_id }));
}
