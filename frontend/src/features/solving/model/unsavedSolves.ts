import { t } from '@lingui/core/macro';
import type { QueryClient } from '@tanstack/react-query';
import { create } from 'zustand';

import { useAuthStore } from '@/features/identity';
import { ApiError } from '@/services/api';
import { type Puzzle, puzzleName, USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { toast } from '@/shared/ui';

import { sessionsQuery, showSavedSolve } from '../api/queries';
import { createSession, createSolve, updateSolve } from '../api/solvingApi';
import type { Solve, SolveSession, TimedSolve } from '../api/types';

/** A signed-in user's solve that the API has not confirmed yet. */
export interface UnsavedSolve extends TimedSolve {
  user_id: string;
  /** Its cube, in case its session is deleted. Missing for the usual one. */
  puzzle?: Puzzle;
}

interface UnsavedSolvesState {
  solves: UnsavedSolve[];
  /** Whether solves are being sent right now. */
  saving: boolean;
  /** Those that could not be saved, until a later attempt succeeds. */
  failed: readonly string[];
}

export const UNSAVED_SOLVES_KEY = 'cubiland-unsaved-solves';

/** null when the browser's storage cannot be read. */
function readStored(): UnsavedSolve[] | null {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(UNSAVED_SOLVES_KEY) ?? '[]');
    return Array.isArray(stored) ? (stored as UnsavedSolve[]) : null;
  } catch {
    return null;
  }
}

/**
 * Solves wait here from the moment the timer stops until the API confirms
 * them. They are also kept in localStorage, so that neither a failed request
 * nor a closed tab loses a result.
 */
export const useUnsavedSolves = create<UnsavedSolvesState>()(() => ({
  solves: readStored() ?? [],
  saving: false,
  failed: [],
}));

// Set once the storage refuses a change; the solves then live in this tab only.
let memoryOnly = false;

// Another tab saved some of the solves, or added its own.
window.addEventListener('storage', (event) => {
  if (memoryOnly || event.key !== UNSAVED_SOLVES_KEY) return;
  const solves = readStored();
  if (solves) useUnsavedSolves.setState({ solves });
});

function change(update: (solves: UnsavedSolve[]) => UnsavedSolve[]): void {
  // Read again, because another tab may have added or saved solves since.
  const current = (memoryOnly ? null : readStored()) ?? useUnsavedSolves.getState().solves;
  const solves = update(current);
  try {
    if (solves.length > 0) localStorage.setItem(UNSAVED_SOLVES_KEY, JSON.stringify(solves));
    else localStorage.removeItem(UNSAVED_SOLVES_KEY);
  } catch {
    memoryOnly = true;
  }
  useUnsavedSolves.setState({ solves });
}

/**
 * Those the user deleted in this tab. A missing solve alone does not tell:
 * another tab may just have saved it.
 */
const dropped = new Set<string>();

export function addUnsavedSolve(solve: UnsavedSolve): void {
  dropped.delete(solve.id);
  change((solves) => [...solves, solve]);
}

export function changeUnsavedSolve(id: string, changes: Partial<TimedSolve>): void {
  change((solves) => solves.map((solve) => (solve.id === id ? { ...solve, ...changes } : solve)));
}

/**
 * Drops a solve that the user deleted. It can still wait here when the answer
 * to its save was lost, and sending it again would bring it back.
 */
export function dropUnsavedSolve(id: string): void {
  dropped.add(id);
  change((solves) => solves.filter((solve) => solve.id !== id));
}

/** Drops the solves of a session that the user deleted. */
export function dropUnsavedSolves(sessionId: string): void {
  change((solves) =>
    solves.filter((solve) => {
      if (solve.session_id !== sessionId) return true;
      dropped.add(solve.id);
      return false;
    }),
  );
}

/**
 * The newest session with a cube, which is the best guess for a solve without one.
 * The API creates a session for a user without any, but not for each cube.
 */
async function newestWith(
  queryClient: QueryClient,
  sessions: SolveSession[],
  puzzle: Puzzle,
): Promise<SolveSession> {
  const newest = sessions.find((session) => session.puzzle === puzzle);
  if (newest) return newest;
  const created = await createSession({ name: puzzleName(puzzle), puzzle });
  queryClient.setQueryData(sessionsQuery().queryKey, (current) => current && [created, ...current]);
  return created;
}

/** The session a solve goes into. One that ended before they were loaded has none yet. */
export async function sessionIdOf(
  queryClient: QueryClient,
  { session_id, puzzle = USUAL_PUZZLE }: Pick<UnsavedSolve, 'session_id' | 'puzzle'>,
): Promise<string> {
  if (session_id !== null) return session_id;
  const sessions = await queryClient.ensureQueryData(sessionsQuery());
  return (await newestWith(queryClient, sessions, puzzle)).id;
}

async function save(queryClient: QueryClient, solve: UnsavedSolve): Promise<Solve> {
  const sessionId = await sessionIdOf(queryClient, solve);
  if (solve.session_id === null) changeUnsavedSolve(solve.id, { session_id: sessionId });
  // Requests use the current sign-in, which may be someone else's by now.
  if (useAuthStore.getState().user?.id !== solve.user_id) throw new Error('The user signed out.');
  let saved = await createSolve({ ...solve, session_id: sessionId });
  // The stored solve can lack the latest penalty: an earlier attempt reached
  // the server without its answer reaching us, or another tab has just set it.
  for (;;) {
    const latest = useUnsavedSolves.getState().solves.find(({ id }) => id === solve.id);
    if (!latest || latest.penalty === saved.penalty) return saved;
    saved = await updateSolve(saved.id, { penalty: latest.penalty });
  }
}

/** Saves a solve whose session was deleted, for example in another tab. */
async function saveInNewestSession(queryClient: QueryClient, solve: UnsavedSolve): Promise<Solve> {
  const sessions = await queryClient.fetchQuery({ ...sessionsQuery(), staleTime: 0 });
  const session = await newestWith(queryClient, sessions, solve.puzzle ?? USUAL_PUZZLE);
  changeUnsavedSolve(solve.id, { session_id: session.id });
  const saved = await save(queryClient, { ...solve, session_id: session.id });
  toast.info('Session not found', {
    description: t`It was deleted, so your solve was saved in ${session.name}.`,
  });
  return saved;
}

async function saveAll(queryClient: QueryClient, userId: string): Promise<void> {
  const tried = new Set<string>();
  for (;;) {
    // Looked up again each time: a solve may finish while others are sent.
    const solve = useUnsavedSolves
      .getState()
      .solves.find((item) => item.user_id === userId && !tried.has(item.id));
    if (!solve) return;
    tried.add(solve.id);
    try {
      const saved = await save(queryClient, solve).catch((error: unknown) => {
        const isSessionGone = error instanceof ApiError && error.fieldError('session_id');
        // With a session that the user deletes, its solves go as well.
        if (isSessionGone && !dropped.has(solve.id)) {
          return saveInNewestSession(queryClient, solve);
        }
        throw error;
      });
      change((solves) => solves.filter((item) => item.id !== saved.id));
      // Deleted while it was being sent: whoever did that deletes it there too.
      if (!dropped.has(saved.id)) showSavedSolve(queryClient, saved);
      // It can come back at once, with another penalty.
      tried.delete(solve.id);
    } catch (error) {
      // Only these two are about this solve alone. After any other failure the
      // next ones would fail as well, each after its own wait.
      if (!(error instanceof ApiError) || ![409, 422].includes(error.status)) return;
    }
  }
}

let running: Promise<void> | null = null;

/**
 * Sends the user's unsaved solves, oldest first. Resolves when all were tried;
 * those that failed stay in the store.
 */
export function saveUnsavedSolves(queryClient: QueryClient, userId: string): Promise<void> {
  if (running) return running;
  useUnsavedSolves.setState({ saving: true });
  running = saveAll(queryClient, userId).finally(() => {
    running = null;
    // Whatever still waits was tried, or would have failed as well.
    useUnsavedSolves.setState(({ solves }) => ({
      saving: false,
      failed: solves.map(({ id }) => id),
    }));
  });
  return running;
}
