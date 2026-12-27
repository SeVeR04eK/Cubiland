import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';

import { ApiError } from '@/services/api';
import { SOLVED_CUBE } from '@/shared/lib/cubeState';
import { useMounted } from '@/shared/lib/useMounted';
import { Button, ButtonLink, TextLink, TurningCube, type TurningCubeHandle } from '@/shared/ui';

import * as authApi from '../api/authApi';
import { resendErrorMessage, verificationErrorMessage } from '../lib/authErrors';
import { useAuthStore } from '../model/authStore';
import { LAST_TURN, ONE_TURN_TO_GO } from './authCubes';
import styles from './AuthForm.module.css';
import { AuthPage } from './AuthPage';
import type { CheckEmailLocationState } from './CheckEmailPage';
import { LinkExpired } from './LinkExpired';

/** Router state that replaces the token once it has been used. */
interface VerifiedLocationState {
  verified: true;
}

type VerifyState =
  | { kind: 'verifying' }
  | { kind: 'verified' }
  | { kind: 'rejected' }
  | { kind: 'failed'; message: string };

/** Landing page of the emailed link, /verify-email?token=… */
export function VerifyEmailPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const verified = (location.state as VerifiedLocationState | null)?.verified ?? false;
  // The page stays the same one when its token goes, so that the cube can turn.
  const [opened, setOpened] = useState(token);
  if (token && token !== opened) setOpened(token);

  // Opened without a link, so there is nothing to confirm.
  if (!token && !verified) return <Navigate to="/resend-verification" replace />;
  return <VerifyEmail key={opened} token={token} />;
}

function VerifyEmail({ token }: { token: string | null }) {
  const navigate = useNavigate();
  const isMounted = useMounted();
  const isSignedIn = useAuthStore((state) => state.status === 'authenticated');
  const [state, setState] = useState<VerifyState>({ kind: token ? 'verifying' : 'verified' });
  const cube = useRef<TurningCubeHandle>(null);
  const started = useRef(false);

  const verify = useCallback(
    async (link: string) => {
      try {
        await authApi.verifyEmail(link);
        // The user left meanwhile: do not pull them back here.
        if (!isMounted()) return;
        setState({ kind: 'verified' });
        // A token works once: drop it from the address, so that a reload or
        // Back shows this result instead of a rejected link.
        const next: VerifiedLocationState = { verified: true };
        await navigate('/verify-email', { replace: true, state: next });
        // Last, so that the page does not render in the middle of the turn.
        cube.current?.turn(LAST_TURN);
      } catch (error) {
        if (!isMounted()) return;
        const rejected =
          error instanceof ApiError && (error.status === 400 || error.status === 422);
        setState(
          rejected
            ? { kind: 'rejected' }
            : { kind: 'failed', message: verificationErrorMessage(error) },
        );
      }
    },
    [isMounted, navigate],
  );

  useEffect(() => {
    // StrictMode runs effects twice; a second request would find the token used.
    if (!token || started.current) return;
    started.current = true;
    void verify(token);
  }, [token, verify]);

  if (state.kind === 'rejected') {
    return (
      <LinkExpired
        send={authApi.resendVerification}
        onSent={(email) => {
          const next: CheckEmailLocationState = { email, resent: true };
          void navigate('/check-email', { state: next });
        }}
        explain={resendErrorMessage}
      >
        <Trans>
          Already confirmed? <TextLink to="/login">Sign in</TextLink>
        </Trans>
      </LinkExpired>
    );
  }

  const page = {
    verifying: {
      title: t`Confirming your email`,
      lead: t`This takes a moment. After that you can sign in and start with your first lesson or solve.`,
    },
    verified: {
      title: t`Your email is confirmed`,
      lead: isSignedIn
        ? t`Your account is ready.`
        : t`Your account is ready. Sign in and start with your first lesson or solve.`,
    },
    failed: {
      title: t`Your email is not confirmed yet`,
      lead: state.kind === 'failed' ? state.message : '',
    },
  }[state.kind];

  return (
    <AuthPage
      {...page}
      cube={
        <TurningCube ref={cube} shadow initial={token ? ONE_TURN_TO_GO : { state: SOLVED_CUBE }} />
      }
    >
      {/* Holds the place of the next step, so that nothing moves when it is there. */}
      {state.kind === 'verifying' && (
        <div className={styles.actions}>
          <Button loading loadingLabel={t`Confirming`}>
            <Trans>Sign in</Trans>
          </Button>
        </div>
      )}
      {state.kind === 'verified' && (
        <div className={styles.actions}>
          {isSignedIn ? (
            <ButtonLink to="/">
              <Trans>Go to the overview</Trans>
            </ButtonLink>
          ) : (
            <ButtonLink to="/login">
              <Trans>Sign in</Trans>
            </ButtonLink>
          )}
        </div>
      )}
      {state.kind === 'failed' && token && (
        <div className={styles.actions}>
          <Button
            onClick={() => {
              setState({ kind: 'verifying' });
              void verify(token);
            }}
          >
            <Trans>Try again</Trans>
          </Button>
          <ButtonLink to="/resend-verification" kind="secondary">
            <Trans>Send a new link</Trans>
          </ButtonLink>
        </div>
      )}
    </AuthPage>
  );
}
