import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type FormEvent, useRef, useState } from 'react';

import { ApiError } from '@/services/api';
import { useMounted } from '@/shared/lib/useMounted';
import { Button, PasswordField, StatusMessage, TextLink, toast } from '@/shared/ui';

import { connectGoogle } from '../api/googleApi';
import { loginErrorMessage } from '../lib/authErrors';
import { PASSWORD_MAX_LENGTH } from '../lib/registrationValidation';
import { useAuthStore } from '../model/authStore';
import { authCubes } from './authCubes';
import styles from './AuthForm.module.css';
import { AuthPage } from './AuthPage';
import type { ForgotPasswordLocationState } from './ForgotPasswordPage';
import { WithGoogleIdentity } from './WithGoogleIdentity';

/**
 * There is an account with the address of the Google account. Its password has to be
 * entered once, because the address alone does not show that both have the same owner.
 */
export function GoogleConnectPage() {
  return <WithGoogleIdentity>{(email) => <PasswordForm email={email} />}</WithGoogleIdentity>;
}

function PasswordForm({ email }: { email: string }) {
  const isMounted = useMounted();
  const login = useAuthStore((state) => state.login);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const fieldRef = useRef<HTMLInputElement>(null);

  function refuse(message: string) {
    setError(message);
    fieldRef.current?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFailure(undefined);
    if (!password) {
      refuse(t`Enter your password.`);
      return;
    }

    setSubmitting(true);
    try {
      // The guard of this page then opens the next one.
      await login({ identifier: email, password });
    } catch (reason) {
      if (!isMounted()) return;
      setSubmitting(false);
      if (reason instanceof ApiError && reason.status === 401) {
        refuse(t`This is not the password of that account.`);
      } else setFailure(loginErrorMessage(reason));
      return;
    }
    try {
      await connectGoogle(password);
      toast.success(t`Google is connected`, {
        description: t`From now on you can sign in with it, too.`,
      });
    } catch {
      toast.error(t`Google could not be connected`, {
        description: t`You are signed in all the same. Try it again on your account page.`,
      });
    }
  }

  const recoveryState: ForgotPasswordLocationState = { email };
  return (
    <AuthPage
      isNextStep
      title={t`You have an account`}
      lead={
        <>
          <Trans>
            It belongs to <strong>{email}</strong>. Enter its password once, and Google opens it
            from then on.
          </Trans>
        </>
      }
      cube={authCubes.oneTurn}
    >
      <form className={styles.form} noValidate onSubmit={handleSubmit}>
        {failure && (
          <StatusMessage tone="error" boxed className={styles.alert}>
            {failure}
          </StatusMessage>
        )}
        <div className={styles.fields}>
          {/* For password managers, which save a password together with its account. */}
          <input
            hidden
            readOnly
            type="email"
            name="identifier"
            autoComplete="username"
            value={email}
          />
          <PasswordField
            ref={fieldRef}
            label={t`Password`}
            name="password"
            autoComplete="current-password"
            link={
              <TextLink to="/forgot-password" state={recoveryState}>
                <Trans>Forgot password?</Trans>
              </TextLink>
            }
            value={password}
            maxLength={PASSWORD_MAX_LENGTH}
            required
            readOnly={submitting}
            error={error}
            onChange={(event) => {
              setPassword(event.target.value);
              setError(undefined);
            }}
          />
        </div>
        <Button
          type="submit"
          fullWidth
          className={styles.submit}
          loading={submitting}
          loadingLabel={t`Signing in`}
        >
          <Trans>Sign in and connect</Trans>
        </Button>
      </form>
      <p className={styles.below}>
        <Trans>
          Another account? <TextLink to="/login">Sign in to it</TextLink>
        </Trans>
      </p>
    </AuthPage>
  );
}
