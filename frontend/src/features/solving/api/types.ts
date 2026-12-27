import type { Puzzle } from '@/shared/lib/puzzles';

export type Penalty = 'NONE' | 'PLUS_TWO' | 'DNF';

/** A finished solve as the timer knows it, before or without an account. */
export interface TimedSolve {
  /** UUID v4 chosen here, so that saving the same solve again never stores it twice. */
  id: string;
  /** null for a visitor, and until a signed-in user's sessions are loaded. */
  session_id: string | null;
  /** The measured time. The penalty is kept beside it and never added to it. */
  duration_ms: number;
  /**
   * When each step ended, counted from the start. The last one ends with the solve
   * and is left out. Missing without steps.
   */
  step_ends_ms?: number[] | null;
  penalty: Penalty;
  scramble: string | null;
  /** The solution, if a connected cube has told it. The user can change it later. */
  reconstruction?: string | null;
  solved_at: string;
}

/** What the user has written about a solve. */
export interface SolveNotes {
  note: string | null;
  /** The moves of the solution as text, with a step in each line. */
  reconstruction: string | null;
}

/** A solve as the API returns it. */
export interface Solve extends Omit<TimedSolve, 'reconstruction'>, SolveNotes {
  session_id: string;
  created_at: string;
  updated_at: string;
}

/** A solve from the file of another timer. */
export type ImportedSolve = Pick<
  Solve,
  'duration_ms' | 'step_ends_ms' | 'penalty' | 'scramble' | 'note' | 'solved_at'
>;

export interface SolveSession {
  id: string;
  name: string;
  /** The folder that the user has put it into, if any. */
  folder: string | null;
  /** The cube that its solves are made with. It stays the same. */
  puzzle: Puzzle;
  solve_count: number;
  /** With the penalty; null without a solve that has a time. */
  best_ms: number | null;
  last_solved_at: string | null;
  created_at: string;
  updated_at: string;
}

/** A time or a DNF, as the statistics return it. */
export interface StatisticsResult {
  is_dnf: boolean;
  time_ms: number | null;
}

/** All solves of the user, or of one session, in short. */
export interface StatisticsOverview {
  solve_count: number;
  dnf_count: number;
  /** The times of the solves that have one, added up. */
  total_ms: number;
  /** null without a solve that has a time. */
  personal_best: { solve_id: string; time_ms: number; solved_at: string } | null;
  /** Of the solves that have a time. */
  mean_ms: number | null;
}

/** The best of consecutive solves in one session, and when they were made. */
export interface BestResult extends StatisticsResult {
  session_id: string;
  first_solved_at: string;
  last_solved_at: string;
}

/** How many solves took how long, in ranges of the same size without a gap. */
export interface TimeDistribution {
  step_ms: number;
  /** At most 10, from the fastest solve on. The last one is open if `to_ms` is null. */
  ranges: { from_ms: number; to_ms: number | null; solve_count: number }[];
}

export interface StatisticsTimes {
  /** At most the newest 50,000 solves count. */
  solve_count: number;
  mean_ms: number | null;
  /** null with too few solves. */
  metrics: {
    metric: 'SINGLE' | 'MO3' | 'AO5' | 'AO12' | 'AO25' | 'AO50' | 'AO100';
    current: StatisticsResult | null;
    best: BestResult | null;
  }[];
  /** null without a time. */
  distribution: TimeDistribution | null;
}

/** What a goal is about: the best of a metric, or the solves of a day. */
export type GoalKind = 'SINGLE' | 'AO5' | 'AO12' | 'AO100' | 'SOLVES_A_DAY';

/** What a user wants to reach, with one goal of each kind at most. */
export interface Goal {
  kind: GoalKind;
  /** The milliseconds that a result has to be faster than, or the number of solves. */
  target: number;
  set_at: string;
}

export interface Page<Item> {
  items: Item[];
  pagination: { limit: number; offset: number; total: number };
}
