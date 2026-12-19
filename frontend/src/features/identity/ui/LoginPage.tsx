import { type FormEvent, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';

import { Button, Card, StatusMessage, TextField, toast } from '@/shared/ui';

import { loginErrorMessage } from '../lib/authErrors';
import { type LoginLocationState, safeRedirectPath } from '../lib/redirect';
import { type SignOutReason, useAuthStore } from '../model/authStore';
import styles from './AuthForm.module.css';

interface FieldErrors {
  identifier?: string;
  password?: string;
}

const SIGN_OUT_NOTICES: Record<SignOutReason, string> = {
  logout: 'You have signed out.',
  expired: 'Your session has expired. Sign in again to continue.',
  'other-tab': 'You signed out in another tab.',
};

function validate(identifier: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!identifier.trim()) errors.identifier = 'Enter your email or username.';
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
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const identifierRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const errors = validate(identifier, password);
    setFieldErrors(errors);
    setFormError(null);
    if (errors.identifier) {
      identifierRef.current?.focus();
      return;
    }
    if (errors.password) {
      passwordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await login({ identifier: identifier.trim(), password });
      toast.success('You are signed in.');
      await navigate(safeRedirectPath(location.state), { replace: true });
    } catch (error) {
      setFormError(loginErrorMessage(error));
      // Keep the identifier, never the password.
      setPassword('');
      passwordRef.current?.focus();
      setSubmitting(false);
    }
  }

  return (
    <Card as="section" aria-labelledby={titleId}>
      <div className={styles.content}>
        <div className={styles.heading}>
          <h1 id={titleId} className={styles.title}>
            Welcome back
          </h1>
          <p className={styles.subtitle}>Access your lessons, saved solves and progress.</p>
        </div>

        {signOutReason && !formError && (
          <p role="status" className={styles.notice}>
            {SIGN_OUT_NOTICES[signOutReason]}
          </p>
        )}

        <form className={styles.form} noValidate onSubmit={handleSubmit} aria-busy={submitting}>
          <TextField
            ref={identifierRef}
            label="Email or username"
            name="identifier"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Enter your email or username"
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
            maxLength={128}
            error={fieldErrors.password}
            onChange={(event) => {
              setPassword(event.target.value);
              setFieldErrors((current) => ({ ...current, password: undefined }));
            }}
          />

          {formError && <StatusMessage tone="error">{formError}</StatusMessage>}

          <div className={styles.actions}>
            <Button type="submit" fullWidth loading={submitting} loadingLabel="Signing in…">
              Sign in
            </Button>
          </div>
        </form>

        <p className={styles.footer}>
          New to Cubiland? <Link to="/register">Create an account</Link>
        </p>
      </div>
    </Card>
  );
}
