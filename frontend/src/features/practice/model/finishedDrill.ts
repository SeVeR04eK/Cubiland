import { useLocation, useNavigate } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { newId } from '@/features/solving';

import type { NewDrillResult } from '../api/types';
import { type Drill, drillPath } from '../lib/drills';
import { addVisitorResult } from './visitorResults';

/** One scramble of a drill, and whether it went as it should. */
export interface ScrambleAttempt {
  moves: string;
  succeeded: boolean;
}

/**
 * A finished drill as its result page gets it, with the address. It stays in
 * the history of the tab, so the page can also be loaded again.
 */
export interface FinishedDrill {
  /** Whose result it is; null for a visitor. */
  userId: string | null;
  result: NewDrillResult;
  attempts: ScrambleAttempt[];
}

/** Leads from the last step of a drill to its result. */
export function useFinishDrill(drill: Drill) {
  const navigate = useNavigate();

  return (attempts: ScrambleAttempt[], averageMs?: number) => {
    const userId = useAuthStore.getState().user?.id ?? null;
    const result: NewDrillResult = {
      id: newId(),
      drill: drill.name,
      attempt_count: attempts.length,
      success_count: attempts.filter(({ succeeded }) => succeeded).length,
      average_ms: averageMs,
      finished_at: new Date().toISOString(),
    };
    if (userId === null) addVisitorResult(result);
    const state: FinishedDrill = { userId, result, attempts };
    // Back leads to the list of drills, not into the one that is over.
    void navigate(drillPath(drill.slug, 'result'), { replace: true, state });
  };
}

/** The drill that led to this page; undefined when the address was opened by itself. */
export function useFinishedDrill(drill: Drill | undefined): FinishedDrill | undefined {
  const { state } = useLocation();
  const finished = state as FinishedDrill | null;
  return finished?.result?.drill === drill?.name ? (finished ?? undefined) : undefined;
}
