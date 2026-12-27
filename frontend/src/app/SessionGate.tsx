import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import type { QueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useState } from 'react';

import { type SessionProblem, startSessionSync, useAuthStore } from '@/features/identity';
import { useRememberSettings, useUserLanguage, useUserTheme } from '@/features/settings';
import { useUserLook } from '@/features/shop';
import { OfflineTimer, useOfflineTimer, useSaveWaitingSolves } from '@/features/solving';
import { Button, MatPage } from '@/shared/ui';

import { BareLayout } from './layout/BareLayout';
import { PageLoading } from './pages/PageLoading';

/** What a visitor can do about a session that could not be checked. */
const PROBLEMS: Record<SessionProblem, string> = {
  unreachable: t`The server could not be reached. Check your connection, then load it again.`,
  busy: t`There were too many requests in a short time. Wait a minute, then load it again.`,
  failed: t`The server has a problem at the moment. Wait a minute, then load it again.`,
};

interface SessionGateProps {
  queryClient: QueryClient;
  /** Makes the timer the page that is shown once there is a session. */
  openTimer: () => void;
  children: ReactNode;
}

/**
 * Restores the session from the refresh cookie before rendering the app, so
 * a reload neither flashes the sign-in page nor shows private pages before
 * the session is known. Also keeps the session in sync across tabs and drops
 * cached server data when the user is signed out or replaced by another.
 */
export function SessionGate({ queryClient, openTimer, children }: SessionGateProps) {
  const status = useAuthStore((state) => state.status);
  const initialize = useAuthStore((state) => state.initialize);

  useUserLook();
  useUserTheme();
  useUserLanguage();
  useRememberSettings();
  useSaveWaitingSolves();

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
    return <PageLoading description={t`Checking your session`} />;
  }

  if (status === 'error') {
    return (
      <BareLayout>
        <NoSession openTimer={openTimer} />
      </BareLayout>
    );
  }

  return children;
}

/** Whoever was signed in here before can use the timer until the server answers. */
function NoSession({ openTimer }: Pick<SessionGateProps, 'openTimer'>) {
  const problem = useAuthStore((state) => state.problem) ?? 'unreachable';
  const initialize = useAuthStore((state) => state.initialize);
  const userId = useOfflineTimer((state) => state.userId);
  const [isTiming, setTiming] = useState(false);

  useEffect(() => {
    if (isTiming) return;
    const load = () => void initialize();
    window.addEventListener('online', load);
    return () => window.removeEventListener('online', load);
  }, [isTiming, initialize]);

  async function connect() {
    await initialize();
    return useAuthStore.getState().status === 'error';
  }

  if (isTiming && userId) return <OfflineTimer userId={userId} onConnect={connect} />;
  return (
    <MatPage
      cube="stuck"
      title={t`The page got stuck`}
      text={PROBLEMS[problem]}
      actions={
        <>
          <Button onClick={() => void initialize()}>
            <Trans>Load it again</Trans>
          </Button>
          {userId && (
            <Button
              kind="secondary"
              onClick={() => {
                setTiming(true);
                openTimer();
              }}
            >
              <Trans>Use the timer</Trans>
            </Button>
          )}
        </>
      }
    />
  );
}
