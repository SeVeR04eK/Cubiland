import { create } from 'zustand';

import { useAuthStore } from '@/features/identity';

import type { ChosenMoves } from '../api/types';

/**
 * The algorithms that a visitor without an account has chosen. Like the solves
 * of the timer, they stay in this tab's memory until it is loaded again (DEC-021).
 */
export const useVisitorChoices = create<{ choices: ChosenMoves[] }>()(() => ({ choices: [] }));

export function setVisitorChoice(caseId: string, entry: ChosenMoves | undefined): void {
  useVisitorChoices.setState(({ choices }) => {
    const others = choices.filter(({ case_id }) => case_id !== caseId);
    return { choices: entry ? [...others, entry] : others };
  });
}

// They are not moved into an account, and the next visitor must not see them.
useAuthStore.subscribe((state, previous) => {
  if (state.status === 'authenticated' && previous.status !== 'authenticated') {
    useVisitorChoices.setState({ choices: [] });
  }
});
