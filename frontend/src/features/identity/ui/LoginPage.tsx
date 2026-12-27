import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type FormEvent, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { ApiError } from '@/services/api';
import { useFeature } from '@/services/features';
import { cx } from '@/shared/lib/cx';
import { dailyScramble } from '@/shared/lib/dailyScramble';
import { useMounted } from '@/shared/lib/useMounted';
import { Button, Cube, PasswordField, StatusMessage, TextField, TextLink } from '@/shared/ui';

import { loginErrorMessage } from '../lib/authErrors';
import { type LoginLocationState, pathAfterSignIn } from '../lib/redirect';
import { type SignOutReason, useAuthStore } from '../model/authStore';
import { useGoogleReturn } from '../model/useGoogleReturn';
import styles from './AuthForm.module.css';
import { AuthPage } from './AuthPage';
import type { ForgotPasswordLocationState } from './ForgotPasswordPage';
import { GoogleButton } from './GoogleButton';
import type { ResendVerificationLocationState } from './ResendVerificationPage';
import { TodaysScramble } from './TodaysScramble';

interface FieldErrors {
  identifier?: string;
  password?: string;
}

interface Failure {
  message: string;
  /** The server knows no such account, password or confirmed address. */
  rejected: boolean;
}

const SIGN_OUT_NOTICES: Record<SignOutReason, string> = {
  logout: t`You are signed out.`,
  'logout-all': t`You are signed out on every device. Sign in again on each one you use.`,
  'logout-pending': t`You are signed out here. The server could not be reached, so Cubiland finishes this the next time it connects.`,
  expired: t`You have been signed out. Sign in again to go on where you were.`,
  'other-tab': t`You signed out in another tab.`,
};

const GOOGLE_FAILED = t`Google could not sign you in. Try it again, or use your password.`;

function validate(identifier: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!identifier.trim()) errors.identifier = t`Enter your email or username.`;
  if (!password) errors.password = t`Enter your password.`;
  return errors;
}

export function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const isMounted = useMounted();
  const login = useAuthStore((state) => state.login);
  const signOutReason = useAuthStore((state) => state.signOutReason);
  const hasGoogle = useFeature('google_sign_in');
  const fromGoogle = useGoogleReturn();
  const nextPage = pathAfterSignIn(location);

  const [scramble] = useState(() => dailyScramble());
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(
    fromGoogle === 'failed' ? { message: GOOGLE_FAILED, rejected: false } : null,
  );

  const identifierRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const errors = validate(identifier, password);
    setFieldErrors(errors);
    setFailure(null);
    if (errors.identifier || errors.password) {
      (errors.identifier ? identifierRef : passwordRef).current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await login({ identifier: identifier.trim(), password });
    } catch (error) {
      if (!isMounted()) return;
      setSubmitting(false);
      setFailure({
        message: loginErrorMessage(error),
        rejected: error instanceof ApiError && error.status === 401,
      });
      return;
    }
    await navigate(nextPage, { replace: true });
  }

  // Saves typing the address again on the pages that ask for it.
  const typedEmail = identifier.includes('@') ? identifier.trim() : '';
  const recoveryState: ForgotPasswordLocationState = { email: typedEmail };
  const resendState: ResendVerificationLocationState = { email: typedEmail };
  const registerState: LoginLocationState = { from: nextPage };

  return (
    <AuthPage
      title={t`Sign in`}
      lead={signOutReason && <span role="status">{SIGN_OUT_NOTICES[signOutReason]}</span>}
      cube={<Cube shadow state={scramble.state} />}
      foot={<TodaysScramble {...scramble} />}
    >
      <form className={cx(styles.form, styles.signIn)} noValidate onSubmit={handleSubmit}>
        {failure && (
          <StatusMessage tone="error" boxed className={styles.alert}>
            {failure.message}
          </StatusMessage>
        )}
        <div className={styles.fields}>
          <TextField
            ref={identifierRef}
            label={t`Email or username`}
            name="identifier"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={identifier}
            maxLength={254}
            required
            readOnly={submitting}
            error={fieldErrors.identifier}
            onChange={(event) => {
              setIdentifier(event.target.value);
              setFieldErrors((current) => ({ ...current, identifier: undefined }));
            }}
          />
          <PasswordField
            ref={passwordRef}
            label={t`Password`}
            name="password"
            autoComplete="current-password"
            link={
              <TextLink to="/forgot-password" state={recoveryState}>
                <Trans>Forgot password?</Trans>
              </TextLink>
            }
            value={password}
            // The backend allows 128 code points; maxLength counts UTF-16
            // units, which is up to twice as many. The backend enforces the
            // real limit.
            maxLength={256}
            required
            readOnly={submitting}
            error={fieldErrors.password}
            onChange={(event) => {
              setPassword(event.target.value);
              setFieldErrors((current) => ({ ...current, password: undefined }));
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
          <Trans>Sign in</Trans>
        </Button>
      </form>
      {hasGoogle && (
        <GoogleButton fullWidth purpose="SIGN_IN" returnTo={nextPage} className={styles.google} />
      )}
      <p className={styles.below}>
        <Trans>
          New here?{' '}
          <TextLink to="/register" state={registerState}>
            Create an account
          </TextLink>
        </Trans>
      </p>
      {/* For every rejected sign-in, as the API never says which accounts are
          not confirmed. */}
      {failure?.rejected && (
        <p className={styles.unconfirmed}>
          <Trans>
            Email not confirmed yet?{' '}
            <TextLink to="/resend-verification" state={resendState}>
              Get a new link
            </TextLink>
          </Trans>
        </p>
      )}
      <p className={styles.timer}>
        <Trans>
          Just want to time a solve? <TextLink to="/timer">Open the timer</TextLink>
        </Trans>
      </p>
    </AuthPage>
  );
}
