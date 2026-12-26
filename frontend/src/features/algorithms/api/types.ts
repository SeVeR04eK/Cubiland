/** One time the user did the moves of a case. */
export interface Attempt {
  id: string;
  case_id: string;
  duration_ms: number;
  performed_at: string;
  created_at: string;
}

export interface CaseAttempts {
  /** The newest attempts, newest first. */
  items: Attempt[];
  /** All attempts, not only those in `items`. */
  attempt_count: number;
  best_ms: number | null;
}

/** What the user says about a case. A case that is not begun has no mark. */
export type Mark = 'LEARNING' | 'LEARNED';

export interface CaseMark {
  case_id: string;
  mark: Mark;
}

export interface BestTime {
  case_id: string;
  best_ms: number;
  attempt_count: number;
}
