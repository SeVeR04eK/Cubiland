import { create } from 'zustand';

import { useAuthStore } from '@/features/identity';

import type { Penalty, TimedSolve } from '../api/types';

/**
 * Solves of a visitor without an account. They stay in this tab's memory, so
 * they survive a visit to another page, but not a reload (DEC-021).
 */
export const useVisitorSolves = create<{ solves: TimedSolve[] }>()(() => ({ solves: [] }));

export function addVisitorSolve(solve: TimedSolve): void {
  useVisitorSolves.setState(({ solves }) => ({ solves: [...solves, solve] }));
}

export function changeVisitorPenalty(id: string, penalty: Penalty): void {
  useVisitorSolves.setState(({ solves }) => ({
    solves: solves.map((solve) => (solve.id === id ? { ...solve, penalty } : solve)),
  }));
}

// They are not moved into an account, and the next visitor must not see them.
useAuthStore.subscribe((state, previous) => {
  if (state.status === 'authenticated' && previous.status !== 'authenticated') {
    useVisitorSolves.setState({ solves: [] });
  }
});
