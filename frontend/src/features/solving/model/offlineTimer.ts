import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { useAuthStore } from '@/features/identity';

import type { SolveSession } from '../api/types';
import { saveUnsavedSolves, useUnsavedSolves } from './unsavedSolves';

interface OfflineTimer {
  /** Who was signed in last. Solves without a connection are theirs. */
  userId: string | null;
  /** Where their solves went last. Missing until they have used the timer here. */
  session: Pick<SolveSession, 'id' | 'name' | 'puzzle'> | null;
}

const NOBODY: OfflineTimer = { userId: null, session: null };

/** What the timer has to know to work while the server cannot be reached. */
export const useOfflineTimer = create<OfflineTimer>()(
  persist(() => NOBODY, { name: 'cubiland-offline-timer' }),
);

export function rememberSession(userId: string, { id, name, puzzle }: SolveSession): void {
  useOfflineTimer.setState({ userId, session: { id, name, puzzle } });
}

useAuthStore.subscribe(({ status, user }) => {
  // Whoever uses this browser next must not add solves to the account.
  if (status === 'anonymous') useOfflineTimer.setState(NOBODY);
  else if (user && user.id !== useOfflineTimer.getState().userId) {
    useOfflineTimer.setState({ userId: user.id, session: null });
  }
});

/** Sends the solves that wait in this browser as soon as their user is signed in, on any page. */
export function useSaveWaitingSolves(): void {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id);

  useEffect(() => {
    const { solves } = useUnsavedSolves.getState();
    if (userId && solves.some((solve) => solve.user_id === userId)) {
      void saveUnsavedSolves(queryClient, userId);
    }
  }, [queryClient, userId]);
}
