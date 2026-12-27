import { t } from '@lingui/core/macro';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { LastLayerSet } from '@/features/algorithms';

import { CASE_GROUPS, CASES } from '../lib/questions';

interface ChosenGroups {
  /** The set that is asked for. The groups of the other one are kept. */
  set: LastLayerSet;
  /** The names of the groups whose cases are asked for. */
  groups: Record<LastLayerSet, string[]>;
}

/** The ones that a beginner meets first. */
const FIRST_GROUPS = {
  PLL: CASE_GROUPS.PLL.slice(0, 3).map(({ name }) => name),
  OLL: [t`Cross`],
};

/** The groups of cases for "Name the case", remembered by this browser. */
export const useStoredGroups = create<ChosenGroups>()(
  persist((): ChosenGroups => ({ set: 'PLL', groups: FIRST_GROUPS }), {
    name: 'cubiland-practice-cases',
    version: 1,
    // Before there was a choice between two sets, only groups of PLL were kept.
    migrate: (stored) => ({
      set: 'PLL',
      groups: { ...FIRST_GROUPS, PLL: (stored as { groups: string[] }).groups },
    }),
  }),
);

export function useChosenGroups() {
  const { set, groups } = useStoredGroups();
  return {
    set,
    isChosen: (group: string) => groups[set].includes(group),
    cases: CASES[set].filter(({ group }) => groups[set].includes(group)),
  };
}

export const chooseSet = (set: LastLayerSet) => useStoredGroups.setState({ set });

/** Adds a group of the chosen set, or takes it away. */
export function toggleGroup(group: string): void {
  useStoredGroups.setState(({ set, groups }) => ({
    groups: {
      ...groups,
      [set]: groups[set].includes(group)
        ? groups[set].filter((name) => name !== group)
        : [...groups[set], group],
    },
  }));
}
