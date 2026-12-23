import type { QueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect } from 'react';

import { startSessionSync, useAuthStore } from '@/features/identity';
import { ErrorState } from '@/shared/ui';

import { PageLoading } from './pages/PageLoading';
import styles from './pages/StatePage.module.css';

interface SessionGateProps {
  queryClient: QueryClient;
  children: ReactNode;
}

/**
 * Restores the session from the refresh cookie before rendering the app, so
 * a reload neither flashes the sign-in page nor shows private pages before
 * the session is known. Also keeps the session in sync across tabs and drops
 * cached server data when the user is signed out or replaced by another.
 */
export function SessionGate({ queryClient, children }: SessionGateProps) {
  const status = useAuthStore((state) => state.status);
  const initialize = useAuthStore((state) => state.initialize);

  useEffect(() => {
    const stopSync = startSessionSync();
    const stopCacheReset = useAuthStore.subscribe((state, previous) => {
      if (previous.user && previous.user.id !== state.user?.id) {
        // Never show the next user this user's data.
        queryClient.clear();
      }
    });
    void initialize();
    return () => {
      stopSync();
      stopCacheReset();
    };
  }, [initialize, queryClient]);

  if (status === 'unknown') {
    return <PageLoading description="Checking your session…" />;
  }

  if (status === 'error') {
    return (
      <main className={styles.page}>
        <ErrorState
          headingLevel={1}
          title="Cubiland is unavailable"
          message="The server could not be reached. Check your connection and try again."
          onRetry={() => void initialize()}
        />
      </main>
    );
  }

  return children;
}
