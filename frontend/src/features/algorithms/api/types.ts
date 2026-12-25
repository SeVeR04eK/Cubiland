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

export interface BestTime {
  case_id: string;
  best_ms: number;
  attempt_count: number;
}
