import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { CASE_GROUPS, CASES } from '../lib/questions';

interface ChosenGroups {
  /** The names of the groups whose cases are asked for. */
  groups: string[];
}

/** The groups of cases for "Name the case", remembered by this browser. */
export const useStoredGroups = create<ChosenGroups>()(
  // The first three are the ones that a beginner meets first.
  persist((): ChosenGroups => ({ groups: CASE_GROUPS.slice(0, 3).map(({ name }) => name) }), {
    name: 'cubiland-practice-cases',
  }),
);

export function useChosenGroups() {
  const { groups } = useStoredGroups();
  return {
    isChosen: (group: string) => groups.includes(group),
    cases: CASES.filter(({ group }) => groups.includes(group)),
  };
}

export function toggleGroup(group: string): void {
  useStoredGroups.setState(({ groups }) => ({
    groups: groups.includes(group) ? groups.filter((name) => name !== group) : [...groups, group],
  }));
}
