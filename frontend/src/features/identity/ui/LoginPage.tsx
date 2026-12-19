import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import { Button, ErrorState, LoadingState, TextField, toast } from '@/shared/ui';

import { loginErrorMessage } from '../lib/authErrors';
import { type LoginLocationState, safeRedirectPath } from '../lib/redirect';
import { type SignOutReason, useAuthStore } from '../model/authStore';
import styles from './AuthForm.module.css';
import { AuthPage } from './AuthPage';

interface FieldErrors {
  identifier?: string;
  password?: string;
}

type SubmitState =
  | { kind: 'editing'; retry?: boolean }
  | { kind: 'submitting' }
  | { kind: 'failed'; message: string };

const SIGN_OUT_NOTICES: Record<SignOutReason, { title: string; description: string }> = {
  logout: { title: 'Signed out', description: 'You have signed out.' },
  'logout-pending': {
    title: 'Signed out on this device',
    description:
      'The server could not be reached. Cubiland will finish signing you out the next time it connects.',
  },
  expired: { title: 'Session expired', description: 'Sign in again to continue.' },
  'other-tab': { title: 'Signed out', description: 'You signed out in another tab.' },
};

function validate(identifier: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!identifier.trim()) errors.identifier = 'Enter your username or e-mail.';
  if (!password) errors.password = 'Enter your password.';
  return errors;
}

export function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);
  const signOutReason = useAuthStore((state) => state.signOutReason);

  const prefill = (location.state as LoginLocationState | null)?.identifier ?? '';
  const [identifier, setIdentifier] = useState(prefill);
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submit, setSubmit] = useState<SubmitState>({ kind: 'editing' });

  const identifierRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  // Back from the error panel, the form is new: continue at the password.
  useEffect(() => {
    if (submit.kind === 'editing' && submit.retry) passwordRef.current?.focus();
  }, [submit]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const errors = validate(identifier, password);
    setFieldErrors(errors);
    if (errors.identifier) {
      identifierRef.current?.focus();
      return;
    }
    if (errors.password) {
      passwordRef.current?.focus();
      return;
    }

    setSubmit({ kind: 'submitting' });
    try {
      await login({ identifier: identifier.trim(), password });
      toast.success('You are signed in.');
      await navigate(safeRedirectPath(location.state), { replace: true });
    } catch (error) {
      // Keep the identifier for the retry, never the password.
      setPassword('');
      setSubmit({ kind: 'failed', message: loginErrorMessage(error) });
    }
  }

  // The design's state panels replace the form, one state at a time.
  let content;
  if (submit.kind === 'submitting') {
    content = <LoadingState headingLevel={2} description="Signing in…" />;
  } else if (submit.kind === 'failed') {
    const backToForm = () => setSubmit({ kind: 'editing', retry: true });
    content = (
      <ErrorState
        headingLevel={2}
        description={submit.message}
        onRetry={backToForm}
        onDismiss={backToForm}
      />
    );
  } else {
    const notice = signOutReason ? SIGN_OUT_NOTICES[signOutReason] : null;
    content = (
      <section aria-labelledby={titleId} className={styles.card}>
        <h2 id={titleId} className={styles.cardTitle}>
          Welcome back
        </h2>

        <form className={styles.form} noValidate onSubmit={handleSubmit}>
          {notice && (
            <p role="status" className={styles.notice}>
              <span className={styles.noticeTitle}>{notice.title}</span>
              {notice.description}
            </p>
          )}
          <TextField
            ref={identifierRef}
            label="Account identifier"
            name="identifier"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Enter your username or e-mail"
            value={identifier}
            maxLength={254}
            error={fieldErrors.identifier}
            onChange={(event) => {
              setIdentifier(event.target.value);
              setFieldErrors((current) => ({ ...current, identifier: undefined }));
            }}
          />
          <TextField
            ref={passwordRef}
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            // The backend allows 128 code points; maxLength counts UTF-16
            // units, which is up to twice as many. The backend enforces the
            // real limit.
            maxLength={256}
            error={fieldErrors.password}
            onChange={(event) => {
              setPassword(event.target.value);
              setFieldErrors((current) => ({ ...current, password: undefined }));
            }}
          />
          <Button type="submit" fullWidth className={styles.submit}>
            Sign in
          </Button>
        </form>

        <div className={styles.links}>
          <p>
            <span className={styles.prompt}>New to Cubiland?</span>
            <Link to="/register" className={styles.link}>
              Create an account
            </Link>
          </p>
        </div>
      </section>
    );
  }

  return (
    <AuthPage title="Sign in" subtitle="Access your lessons, saved solves and progress.">
      {content}
    </AuthPage>
  );
}
