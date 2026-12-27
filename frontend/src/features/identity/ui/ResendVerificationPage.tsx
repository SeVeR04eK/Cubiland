import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useLocation, useNavigate } from 'react-router';

import { TextLink } from '@/shared/ui';

import * as authApi from '../api/authApi';
import { resendErrorMessage } from '../lib/authErrors';
import { authCubes } from './authCubes';
import { AuthMotto, AuthPage } from './AuthPage';
import type { CheckEmailLocationState } from './CheckEmailPage';
import { EmailForm } from './EmailForm';

/** Router state the sign-in page passes to /resend-verification. */
export interface ResendVerificationLocationState {
  email?: string;
}

/** Requests a new link to confirm an address, without registering again. */
export function ResendVerificationPage() {
  const navigate = useNavigate();
  const state = useLocation().state as ResendVerificationLocationState | null;

  return (
    <AuthPage
      title={t`Confirm your email`}
      lead={t`Enter the address of your account. If it still has to be confirmed, we send you a new link.`}
      cube={authCubes.oneTurn}
      foot={
        <AuthMotto>
          <Trans>One turn to go</Trans>
        </AuthMotto>
      }
    >
      <EmailForm
        initialEmail={state?.email}
        submitLabel={t`Send a new link`}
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
      </EmailForm>
    </AuthPage>
  );
}
