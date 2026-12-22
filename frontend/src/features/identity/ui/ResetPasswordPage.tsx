import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';

import { ApiError, isUnconfirmed, REQUEST_TIMEOUT_MS, withDeadline } from '@/services/api';
import { useMounted } from '@/shared/lib/useMounted';
import {
  Button,
  ButtonLink,
  ErrorState,
  LoadingState,
  PasswordField,
  SuccessState,
} from '@/shared/ui';

import * as authApi from '../api/authApi';
import { recoveryErrorMessage } from '../lib/authErrors';
import {
  PASSWORD_MAX_LENGTH,
  validateNewPassword,
  validatePasswordConfirmation,
} from '../lib/registrationValidation';
import { useAuthStore } from '../model/authStore';
import styles from './AuthForm.module.css';
import { AuthPage } from './AuthPage';

/** Router state that replaces the token once it has been used. */
interface RecoveredLocationState {
  recovered: true;
}

interface FieldErrors {
  password?: string;
  confirmPassword?: string;
}

type SubmitState =
  | { kind: 'editing'; focus?: keyof FieldErrors }
  | { kind: 'submitting' }
  | { kind: 'rejected'; maybeSaved: boolean }
  | { kind: 'failed'; message: string };

/** Landing page of the emailed link, /reset-password?token=… */
export function ResetPasswordPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  if (token) return <ResetPassword key={token} token={token} />;
  if ((location.state as RecoveredLocationState | null)?.recovered) {
    return (
      <AuthPage
        title="Recover access"
        subtitle="Get back to your Cubiland account."
        className={styles.recoveryPage}
      >
        <SuccessState
          title="Recover access"
          message="Your account access has been recovered."
          action={<ButtonLink to="/login">Back to sign in</ButtonLink>}
        />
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
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submit, setSubmit] = useState<SubmitState>({ kind: 'editing' });
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);
  /** An earlier attempt got no answer, so it may have used up the link. */
  const unconfirmed = useRef(false);
  const titleId = useId();

  useEffect(() => {
    if (submit.kind !== 'editing' || !submit.focus) return;
    const ref = submit.focus === 'password' ? passwordRef : confirmPasswordRef;
    ref.current?.focus();
  }, [submit]);

  function showForm(errors: FieldErrors) {
    setFieldErrors(errors);
    const focus = !errors.password && errors.confirmPassword ? 'confirmPassword' : 'password';
    setSubmit({ kind: 'editing', focus });
  }

  async function finish() {
    // The token works once: drop it from the address, unless the user left
    // meanwhile. Done first, because a failed session check below replaces
    // the page.
    if (isMounted()) {
      const recovered: RecoveredLocationState = { recovered: true };
      await navigate('/reset-password', { replace: true, state: recovered });
    }
    // The reset ended every session of its account. If someone is signed in
    // here, check whether that was theirs.
    const { status, initialize } = useAuthStore.getState();
    if (status === 'authenticated') await initialize();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors: FieldErrors = {
      password: validateNewPassword(password),
      confirmPassword: validatePasswordConfirmation(password, confirmPassword),
    };
    if (errors.password || errors.confirmPassword) {
      showForm(errors);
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
        // The backend checks a list of breached passwords but does not name
        // the rule that failed.
        showForm({
          password: 'This password is too common or has appeared in a data breach. Choose another.',
        });
      } else {
        const message = recoveryErrorMessage(error);
        setSubmit({
          kind: 'failed',
          message: isUnconfirmed(error)
            ? `${message} Your new password may already be saved.`
            : message,
        });
      }
      return;
    }

    await finish();
  }

  let content;
  if (submit.kind === 'submitting') {
    content = <LoadingState title="Set a new password" description="Saving your new password…" />;
  } else if (submit.kind === 'rejected' && submit.maybeSaved) {
    content = (
      <ErrorState
        title="Check your new password"
        message="This link no longer works, so the new password from your earlier attempt may be saved. Try signing in with that one."
        action={
          <>
            <ButtonLink to="/login">Back to sign in</ButtonLink>
            <ButtonLink to="/forgot-password" kind="secondary">
              Request a new link
            </ButtonLink>
          </>
        }
      />
    );
  } else if (submit.kind === 'rejected') {
    content = (
      <ErrorState
        title="Recovery link expired"
        message="This link has expired or was already used."
        action={<ButtonLink to="/forgot-password">Request a new link</ButtonLink>}
      />
    );
  } else if (submit.kind === 'failed') {
    content = (
      <ErrorState
        variant="form"
        title="Set a new password"
        message={submit.message}
        onRetry={() => showForm({})}
      />
    );
  } else {
    content = (
      <section aria-labelledby={titleId} className={styles.card}>
        <h2 id={titleId}>Set a new password</h2>

        <form className={styles.form} noValidate onSubmit={handleSubmit}>
          <PasswordField
            ref={passwordRef}
            label="New password"
            name="password"
            autoComplete="new-password"
            placeholder="Enter your new password"
            hint="Saving it signs you out on every device."
            value={password}
            maxLength={PASSWORD_MAX_LENGTH}
            error={fieldErrors.password}
            onChange={(event) => {
              setPassword(event.target.value);
              setFieldErrors((current) => ({ ...current, password: undefined }));
            }}
          />
          <PasswordField
            ref={confirmPasswordRef}
            label="Confirm new password"
            name="confirm_password"
            autoComplete="new-password"
            placeholder="Confirm your new password"
            value={confirmPassword}
            maxLength={PASSWORD_MAX_LENGTH}
            error={fieldErrors.confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              setFieldErrors((current) => ({ ...current, confirmPassword: undefined }));
            }}
          />
          <Button type="submit" fullWidth className={styles.submit}>
            Save new password
          </Button>
        </form>

        <p className={styles.footer}>
          <Link to="/login" className={styles.link}>
            Back to sign in
          </Link>
        </p>
      </section>
    );
  }

  return (
    <AuthPage
      title="Recover access"
      subtitle="Get back to your Cubiland account."
      className={styles.recoveryPage}
    >
      {content}
    </AuthPage>
  );
}
