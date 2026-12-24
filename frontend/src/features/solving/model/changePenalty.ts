import type { QueryClient } from '@tanstack/react-query';

import { reloadSolves } from '../api/queries';
import type { Penalty } from '../api/types';
import {
  addUnsavedSolve,
  changeUnsavedSolve,
  dropUnsavedSolve,
  saveUnsavedSolves,
  type UnsavedSolve,
  useUnsavedSolves,
} from './unsavedSolves';

const isWaiting = (id: string) => useUnsavedSolves.getState().solves.some((item) => item.id === id);

/**
 * Changes the penalty of a solve on the page at once. A saved solve waits with
 * the others until the API has the change, so several changes in a row arrive
 * in their order. Resolves with false, and the old penalty, if that failed.
 */
export async function changePenalty(
  queryClient: QueryClient,
  solve: UnsavedSolve,
  penalty: Penalty,
): Promise<boolean> {
  if (isWaiting(solve.id)) {
    changeUnsavedSolve(solve.id, { penalty });
    return true;
  }
  addUnsavedSolve({ ...solve, penalty });
  await saveUnsavedSolves(queryClient, solve.user_id);
  if (!isWaiting(solve.id)) return true;
  dropUnsavedSolve(solve.id);
  // The API may have the change although its answer got lost.
  reloadSolves(queryClient);
  return false;
}
