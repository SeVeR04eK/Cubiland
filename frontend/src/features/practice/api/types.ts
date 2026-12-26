export type DrillName =
  'NAME_THE_CASE' | 'ONE_ALGORITHM' | 'SLOWEST_CASES' | 'WHITE_CROSS' | 'SLOW_SOLVE';

/** What came out of a finished drill. API_DESIGN.md, section 9.2, says which values each one has. */
export interface NewDrillResult {
  /** Chosen here, so that a result can be sent again without being stored twice. */
  id: string;
  drill: DrillName;
  case_id?: string;
  attempt_count: number;
  success_count?: number;
  average_ms?: number;
  finished_at: string;
}

export interface DrillResult {
  id: string;
  drill: DrillName;
  case_id: string | null;
  attempt_count: number;
  success_count: number | null;
  average_ms: number | null;
  finished_at: string;
  created_at: string;
}
