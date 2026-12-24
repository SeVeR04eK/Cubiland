import { useLocation, useNavigate } from 'react-router';

import { TextLink } from '@/shared/ui';

import * as authApi from '../api/authApi';
import { recoveryErrorMessage } from '../lib/authErrors';
import { authCubes } from './authCubes';
import { AuthPage } from './AuthPage';
import { EmailForm } from './EmailForm';
import { SendAgain } from './SendAgain';

/** Router state passed to /forgot-password. */
export interface ForgotPasswordLocationState {
  email?: string;
  /** A link was requested for the address, so the page says where to look. */
  sent?: boolean;
}

/** Requests an emailed link to set a new password. */
export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const { email = '', sent = false } =
    (useLocation().state as ForgotPasswordLocationState | null) ?? {};

  if (email && sent) {
    const another: ForgotPasswordLocationState = {};
    return (
      <AuthPage
        title="Check your email"
        lead={
          // The API answers alike for every address: claim no delivery.
          <>
            If <strong>{email}</strong> belongs to an account, a link to set a new password is on
            its way.
          </>
        }
        cube={authCubes.forgotten}
      >
        <SendAgain
          key={email}
          send={() => authApi.requestPasswordReset(email)}
          explain={recoveryErrorMessage}
        >
          <TextLink to="/forgot-password" state={another}>
            Use another address
          </TextLink>
        </SendAgain>
      </AuthPage>
    );
  }

  return (
    <AuthPage
      title="Forgot your password?"
      lead="Enter your email address. If it belongs to an account, a link to set a new password is on its way."
      cube={authCubes.forgotten}
    >
      <EmailForm
        initialEmail={email}
        submitLabel="Send the link"
        send={authApi.requestPasswordReset}
        onSent={(address) => {
          const next: ForgotPasswordLocationState = { email: address, sent: true };
          void navigate('/forgot-password', { state: next });
        }}
        explain={recoveryErrorMessage}
      >
        <TextLink to="/login">Back to sign in</TextLink>
      </EmailForm>
    </AuthPage>
  );
}
