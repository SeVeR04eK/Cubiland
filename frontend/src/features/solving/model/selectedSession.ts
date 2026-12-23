import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SelectedSessionState {
  /** Whose choice it is: another user of this browser starts with their own. */
  userId: string | null;
  sessionId: string | null;
}

/** The session new solves go into. The API does not store the choice. */
export const useSelectedSession = create<SelectedSessionState>()(
  persist(() => ({ userId: null as string | null, sessionId: null as string | null }), {
    name: 'cubiland-solve-session',
  }),
);

export function selectSession(userId: string, sessionId: string): void {
  useSelectedSession.setState({ userId, sessionId });
}
