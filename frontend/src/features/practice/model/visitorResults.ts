import { create } from 'zustand';

import { useAuthStore } from '@/features/identity';

import type { DrillName, NewDrillResult } from '../api/types';

type VisitorResults = Partial<Record<DrillName, NewDrillResult>>;

/**
 * The last results of a visitor without an account. Like the solves of the
 * timer, they stay in this tab's memory until it is loaded again (DEC-021).
 */
export const useVisitorResults = create<{ results: VisitorResults }>()(() => ({ results: {} }));

export function addVisitorResult(result: NewDrillResult): void {
  useVisitorResults.setState(({ results }) => ({
    results: { ...results, [result.drill]: result },
  }));
}

// They are not moved into an account, and the next visitor must not see them.
useAuthStore.subscribe((state, previous) => {
  if (state.status === 'authenticated' && previous.status !== 'authenticated') {
    useVisitorResults.setState({ results: {} });
  }
});
