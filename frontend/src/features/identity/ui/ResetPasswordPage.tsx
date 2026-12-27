import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type FormEvent, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';

import { ApiError, isUnconfirmed, REQUEST_TIMEOUT_MS, withDeadline } from '@/services/api';
import { useMounted } from '@/shared/lib/useMounted';
import { Button, ButtonLink, PasswordField, StatusMessage, TextLink } from '@/shared/ui';

import * as authApi from '../api/authApi';
import { PASSWORD_REFUSED, recoveryErrorMessage } from '../lib/authErrors';
import { PASSWORD_SAVED, type PasswordSavedState } from '../lib/passwordSaved';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  validateNewPassword,
} from '../lib/registrationValidation';
import { useAuthStore } from '../model/authStore';
import { authCubes } from './authCubes';
import styles from './AuthForm.module.css';
import { AuthPage } from './AuthPage';
import type { ForgotPasswordLocationState } from './ForgotPasswordPage';
import { LinkExpired } from './LinkExpired';

type SubmitState =
  | { kind: 'editing'; failure?: string }
  | { kind: 'submitting' }
  | { kind: 'rejected'; maybeSaved: boolean };

/** Landing page of the emailed link, /reset-password?token=… */
export function ResetPasswordPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  if (token) return <ResetPassword key={token} token={token} />;
  if ((location.state as PasswordSavedState | null)?.recovered) {
    return (
      <AuthPage
        title={t`Your new password is saved`}
        lead={t`You are signed out everywhere. Sign in again on each device you use.`}
        cube={authCubes.solved}
      >
        <div className={styles.actions}>
          <ButtonLink to="/login">
            <Trans>Sign in</Trans>
          </ButtonLink>
        </div>
      </AuthPage>
    );
  }
  // Opened without a link, so there is no account to set a password for.
  return <Navigate to="/forgot-password" replace />;
}

function ResetPassword({ token }: { token: string }) {
  const navigate = useNavigate();
  const isMounted = useMounted();
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [submit, setSubmit] = useState<SubmitState>({ kind: 'editing' });
  const passwordRef = useRef<HTMLInputElement>(null);
  /** An earlier attempt got no answer, so it may have used up the link. */
  const unconfirmed = useRef(false);

  function refuse(message: string) {
    setFieldError(message);
    setSubmit({ kind: 'editing' });
    passwordRef.current?.focus();
  }

  async function finish() {
    // The token works once: drop it from the address, unless the user left
    // meanwhile. Done first, because a failed session check below replaces
    // the page.
    if (isMounted()) {
      await navigate(PASSWORD_SAVED.to, { replace: true, state: PASSWORD_SAVED.state });
    }
    // The reset ended every session of its account. If someone is signed in
    // here, check whether that was theirs.
    const { status, initialize } = useAuthStore.getState();
    if (status === 'authenticated') await initialize();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submit.kind === 'submitting') return;
    const invalid = validateNewPassword(password);
    if (invalid) {
      refuse(invalid);
      return;
    }

    setSubmit({ kind: 'submitting' });
    const request = authApi.resetPassword(token, password);
    try {
      await withDeadline(request, REQUEST_TIMEOUT_MS);
    } catch (error) {
      if (isUnconfirmed(error)) {
        unconfirmed.current = true;
        // The server may still save it, or have saved it: finish on a late
        // answer, and without one check whether the session here survived.
        void request.then(finish, () => useAuthStore.getState().checkSession('expired'));
      }
      if (error instanceof ApiError && error.status === 400) {
        setSubmit({ kind: 'rejected', maybeSaved: unconfirmed.current });
      } else if (error instanceof ApiError && error.status === 422) {
        refuse(PASSWORD_REFUSED);
      } else {
        const message = recoveryErrorMessage(error);
        setSubmit({
          kind: 'editing',
          failure: isUnconfirmed(error)
            ? `${message} ${t`Your new password may already be saved.`}`
            : message,
        });
      }
      return;
    }

    await finish();
  }

  if (submit.kind === 'rejected' && submit.maybeSaved) {
    return (
      <AuthPage
        title={t`Try your new password`}
        lead={t`This link no longer works, so the password from your first try may be saved already.`}
        cube={authCubes.twoLayers}
      >
        <div className={styles.actions}>
          <ButtonLink to="/login">
            <Trans>Sign in</Trans>
          </ButtonLink>
          <ButtonLink to="/forgot-password" kind="secondary">
            <Trans>Send a new link</Trans>
          </ButtonLink>
        </div>
      </AuthPage>
    );
  }

  if (submit.kind === 'rejected') {
    return (
      <LinkExpired
        send={authApi.requestPasswordReset}
        onSent={(email) => {
          const next: ForgotPasswordLocationState = { email, sent: true };
          void navigate('/forgot-password', { state: next });
        }}
        explain={recoveryErrorMessage}
      >
        <TextLink to="/login">
          <Trans>Back to sign in</Trans>
        </TextLink>
      </LinkExpired>
    );
  }

  const failure = submit.kind === 'editing' ? submit.failure : undefined;
  return (
    <AuthPage
      title={t`Set a new password`}
      lead={t`You are then signed out everywhere. Sign in again on each device you use.`}
      cube={authCubes.twoLayers}
    >
      <form className={styles.form} noValidate onSubmit={handleSubmit}>
        {failure && (
          <StatusMessage tone="error" boxed className={styles.alert}>
            {failure}
          </StatusMessage>
        )}
        <div className={styles.fields}>
          <PasswordField
            ref={passwordRef}
            label={t`New password`}
            name="password"
            autoComplete="new-password"
            hint={t`At least ${PASSWORD_MIN_LENGTH} characters.`}
            value={password}
            maxLength={PASSWORD_MAX_LENGTH}
            required
            readOnly={submit.kind === 'submitting'}
            error={fieldError}
            onChange={(event) => {
              setPassword(event.target.value);
              setFieldError(undefined);
            }}
          />
        </div>
        <Button
          type="submit"
          fullWidth
          className={styles.submit}
          loading={submit.kind === 'submitting'}
          loadingLabel={t`Saving`}
        >
          <Trans>Save password</Trans>
        </Button>
      </form>
    </AuthPage>
  );
}
