import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { type Puzzle, USUAL_PUZZLE } from '@/shared/lib/puzzles';

import type { SolveSession } from '../api/types';

interface SelectedSessionState {
  /** Whose choice it is: another user of this browser starts with their own. */
  userId: string | null;
  sessionId: string | null;
  /** Its cube, so that the timer scrambles the right one before the sessions are loaded. */
  puzzle: Puzzle;
}

const NOTHING: SelectedSessionState = { userId: null, sessionId: null, puzzle: USUAL_PUZZLE };

/** The session new solves go into. The API does not store the choice. */
export const useSelectedSession = create<SelectedSessionState>()(
  persist(() => NOTHING, { name: 'cubiland-solve-session' }),
);

export function selectSession(userId: string, { id, puzzle }: SolveSession): void {
  useSelectedSession.setState({ userId, sessionId: id, puzzle });
}
