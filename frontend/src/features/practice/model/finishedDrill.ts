import { useLocation, useNavigate } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { newId } from '@/features/solving';

import type { NewDrillResult } from '../api/types';
import { type Drill, drillPath, TIMED_DRILLS } from '../lib/drills';
import { addVisitorResult } from './visitorResults';

interface Attempt {
  /** Whether it went as it should. */
  succeeded: boolean;
}

/** One scramble of a drill. */
export interface ScrambleAttempt extends Attempt {
  moves: string;
}

/** One question about a case. */
export interface CaseAttempt extends Attempt {
  caseId: string;
  /** The case that the user took it for. */
  answerId: string;
  timeMs: number;
}

/** One time of an algorithm, which is also saved by itself. */
export interface TimedAttempt extends Attempt {
  id: string;
  caseId: string;
  timeMs: number;
  performedAt: string;
}

/** One time of a slow case. */
export interface SlowCaseAttempt extends TimedAttempt {
  /** The mean time of the case before the drill. */
  usualMs: number;
}

/**
 * A finished drill as its result page gets it, with the address. It stays in
 * the history of the tab, so the page can also be loaded again.
 */
export interface FinishedDrill<Kind extends Attempt = Attempt> {
  /** Whose result it is; null for a visitor. */
  userId: string | null;
  result: NewDrillResult;
  attempts: Kind[];
}

/** Leads from the last step of a drill to its result. */
export function useFinishDrill(drill: Drill) {
  const navigate = useNavigate();

  return <Kind extends Attempt>(attempts: Kind[], averageMs?: number, caseId?: string) => {
    const userId = useAuthStore.getState().user?.id ?? null;
    const result: NewDrillResult = {
      id: newId(),
      drill: drill.name,
      case_id: caseId,
      attempt_count: attempts.length,
      success_count: TIMED_DRILLS.includes(drill.name)
        ? undefined
        : attempts.filter(({ succeeded }) => succeeded).length,
      average_ms: averageMs,
      finished_at: new Date().toISOString(),
    };
    if (userId === null) addVisitorResult(result);
    const state: FinishedDrill<Kind> = { userId, result, attempts };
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
