import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { AverageName } from '../api/trends';

/** A line of the solve times chart. */
export type LineName = AverageName | 'mean';

/** The lines that are not ticked in the chart, remembered by this browser. */
export const useHiddenLines = create<{ hidden: LineName[] }>()(
  persist((): { hidden: LineName[] } => ({ hidden: [] }), { name: 'cubiland-hidden-lines' }),
);

export function showLine(name: LineName, isShown: boolean): void {
  useHiddenLines.setState(({ hidden }) => {
    const others = hidden.filter((line) => line !== name);
    return { hidden: isShown ? others : [...others, name] };
  });
}
