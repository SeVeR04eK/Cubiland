import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useState } from 'react';
import { Navigate, useLocation } from 'react-router';

import { TextLink } from '@/shared/ui';

import * as authApi from '../api/authApi';
import { resendErrorMessage } from '../lib/authErrors';
import { authCubes } from './authCubes';
import { AuthMotto, AuthPage } from './AuthPage';
import { SendAgain } from './SendAgain';

/** Router state passed to /check-email. */
export interface CheckEmailLocationState {
  email: string;
  /** The link was requested again, rather than sent by registering. */
  resent?: boolean;
}

/**
 * Shown after registering or requesting a new link: an address must be
 * confirmed before its account can sign in.
 */
export function CheckEmailPage() {
  const state = useLocation().state as CheckEmailLocationState | null;
  const email = state?.email;
  const [resent, setResent] = useState(state?.resent ?? false);

  // Reached without registering, e.g. typed in: nothing to confirm.
  if (!email) return <Navigate to="/register" replace />;

  return (
    <AuthPage
      title={t`Check your email`}
      lead={
        <span role="status">
          {/* The API answers alike for every address: claim no delivery. */}
          {resent ? (
            <>
              <Trans>
                If <strong>{email}</strong> still has to be confirmed, a new link is on its way.
                Only the newest one works.
              </Trans>
            </>
          ) : (
            <>
              <Trans>
                We sent a link to <strong>{email}</strong>. Open it to confirm your address, then
                sign in.
              </Trans>
            </>
          )}
        </span>
      }
      cube={authCubes.oneTurn}
      foot={
        <AuthMotto>
          <Trans>One turn to go</Trans>
        </AuthMotto>
      }
    >
      <SendAgain
        send={() => authApi.resendVerification(email)}
        onSent={() => setResent(true)}
        explain={resendErrorMessage}
      >
        <TextLink to={state.resent ? '/resend-verification' : '/register'}>
          <Trans>Use another address</Trans>
        </TextLink>
      </SendAgain>
    </AuthPage>
  );
}
