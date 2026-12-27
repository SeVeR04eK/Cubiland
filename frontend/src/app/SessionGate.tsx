import type { QueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect } from 'react';

import { type SessionProblem, startSessionSync, useAuthStore } from '@/features/identity';
import { useUserTheme } from '@/features/settings';
import { useUserLook } from '@/features/shop';
import { Button, MatPage } from '@/shared/ui';

import { BareLayout } from './layout/BareLayout';
import { PageLoading } from './pages/PageLoading';

/** What a visitor can do about a session that could not be checked. */
const PROBLEMS: Record<SessionProblem, string> = {
  unreachable: 'The server could not be reached. Check your connection, then load it again.',
  busy: 'There were too many requests in a short time. Wait a minute, then load it again.',
  failed: 'The server has a problem at the moment. Wait a minute, then load it again.',
};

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
  const problem = useAuthStore((state) => state.problem) ?? 'unreachable';
  const initialize = useAuthStore((state) => state.initialize);

  useUserLook();
  useUserTheme();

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
    return <PageLoading description="Checking your session" />;
  }

  if (status === 'error') {
    return (
      <BareLayout>
        <MatPage
          cube="stuck"
          title="The page got stuck"
          text={PROBLEMS[problem]}
          actions={<Button onClick={() => void initialize()}>Load it again</Button>}
        />
      </BareLayout>
    );
  }

  return children;
}
