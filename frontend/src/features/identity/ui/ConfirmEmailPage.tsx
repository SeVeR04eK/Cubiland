import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';

import { ApiError } from '@/services/api';
import { useMounted } from '@/shared/lib/useMounted';
import { Button, ButtonLink } from '@/shared/ui';

import { accountQuery } from '../api/accountQuery';
import * as authApi from '../api/authApi';
import { accountErrorMessage } from '../lib/authErrors';
import { useAuthStore } from '../model/authStore';
import { authCubes } from './authCubes';
import styles from './AuthForm.module.css';
import { AuthPage } from './AuthPage';

/** Router state that replaces the token once it has been used. */
interface ConfirmedLocationState {
  confirmed: true;
}

type ConfirmState =
  | { kind: 'confirming' }
  | { kind: 'confirmed' }
  | { kind: 'rejected' }
  | { kind: 'taken' }
  | { kind: 'failed'; message: string };

/** Landing page of the link that was sent to a new address, /confirm-email?token=… */
export function ConfirmEmailPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const confirmed = (location.state as ConfirmedLocationState | null)?.confirmed ?? false;
  // The page stays the same one when its token goes.
  const [opened, setOpened] = useState(token);
  if (token && token !== opened) setOpened(token);

  // Opened without a link, so there is nothing to confirm.
  if (!token && !confirmed) return <Navigate to="/account/email" replace />;
  return <ConfirmEmail key={opened} token={token} />;
}

function ConfirmEmail({ token }: { token: string | null }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isMounted = useMounted();
  const isSignedIn = useAuthStore((state) => state.status === 'authenticated');
  const [state, setState] = useState<ConfirmState>({ kind: token ? 'confirming' : 'confirmed' });
  const started = useRef(false);

  const confirm = useCallback(
    async (link: string) => {
      try {
        await authApi.confirmEmailChange(link);
        // The account page may have shown the old address a moment ago.
        void queryClient.invalidateQueries({ queryKey: accountQuery().queryKey });
        // The user left meanwhile: do not pull them back here.
        if (!isMounted()) return;
        setState({ kind: 'confirmed' });
        // A token works once: drop it from the address, so that a reload or
        // Back shows this result instead of a rejected link.
        const next: ConfirmedLocationState = { confirmed: true };
        await navigate('/confirm-email', { replace: true, state: next });
      } catch (error) {
        if (!isMounted()) return;
        const status = error instanceof ApiError ? error.status : 0;
        if (status === 400 || status === 422) setState({ kind: 'rejected' });
        else if (status === 409) setState({ kind: 'taken' });
        else setState({ kind: 'failed', message: accountErrorMessage(error) });
      }
    },
    [isMounted, navigate, queryClient],
  );

  useEffect(() => {
    // StrictMode runs effects twice; a second request would find the token used.
    if (!token || started.current) return;
    started.current = true;
    void confirm(token);
  }, [token, confirm]);

  switch (state.kind) {
    case 'confirming':
      return (
        <AuthPage
          title={t`Confirming your new email`}
          lead={t`This takes a moment.`}
          cube={authCubes.oneTurn}
        >
          {/* Holds the place of the next step, so that nothing moves when it is there. */}
          <div className={styles.actions}>
            <Button loading loadingLabel={t`Confirming`}>
              {isSignedIn ? t`Go to your account` : t`Sign in`}
            </Button>
          </div>
        </AuthPage>
      );
    case 'confirmed':
      return (
        <AuthPage
          title={t`Your new email is in use`}
          lead={t`Sign in with it from now on. The old address no longer belongs to your account.`}
          cube={authCubes.solved}
        >
          <div className={styles.actions}>
            {isSignedIn ? (
              <ButtonLink to="/account">
                <Trans>Go to your account</Trans>
              </ButtonLink>
            ) : (
              <ButtonLink to="/login">
                <Trans>Sign in</Trans>
              </ButtonLink>
            )}
          </div>
        </AuthPage>
      );
    case 'rejected':
      return (
        <AuthPage
          title={t`This link no longer works`}
          lead={t`It is older than a day, was used already, or you asked for a newer one. Your account shows which address it uses.`}
          cube={authCubes.twisted}
        >
          <div className={styles.actions}>
            <ButtonLink to="/account">
              <Trans>Go to your account</Trans>
            </ButtonLink>
          </div>
        </AuthPage>
      );
    case 'taken':
      return (
        <AuthPage
          title={t`Another account uses this email`}
          lead={t`It was free when you asked for the link. Your account keeps its old address.`}
          cube={authCubes.twisted}
        >
          <div className={styles.actions}>
            <ButtonLink to="/account/email">
              <Trans>Choose another email</Trans>
            </ButtonLink>
          </div>
        </AuthPage>
      );
    case 'failed':
      return (
        <AuthPage
          title={t`Your new email is not confirmed yet`}
          lead={state.message}
          cube={authCubes.oneTurn}
        >
          {token && (
            <div className={styles.actions}>
              <Button
                onClick={() => {
                  setState({ kind: 'confirming' });
                  void confirm(token);
                }}
              >
                <Trans>Try again</Trans>
              </Button>
            </div>
          )}
        </AuthPage>
      );
  }
}
