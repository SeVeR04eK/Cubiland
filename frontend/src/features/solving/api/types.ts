export type Penalty = 'NONE' | 'PLUS_TWO' | 'DNF';

/** A finished solve as the timer knows it, before or without an account. */
export interface TimedSolve {
  /** UUID v4 chosen here, so that saving the same solve again never stores it twice. */
  id: string;
  /** null for a visitor, and until a signed-in user's sessions are loaded. */
  session_id: string | null;
  /** The measured time. The penalty is kept beside it and never added to it. */
  duration_ms: number;
  penalty: Penalty;
  scramble: string | null;
  solved_at: string;
}

/** A solve as the API returns it. */
export interface Solve extends TimedSolve {
  session_id: string;
  created_at: string;
  updated_at: string;
}

export interface SolveSession {
  id: string;
  name: string;
  solve_count: number;
  created_at: string;
  updated_at: string;
}

export interface Page<Item> {
  items: Item[];
  pagination: { limit: number; offset: number; total: number };
}
