import { fieldMessage } from '@/shared/lib/fieldMessage';
import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type FormEvent, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { ApiError } from '@/services/api';
import { useFeature } from '@/services/features';
import { useMounted } from '@/shared/lib/useMounted';
import { Button, PasswordField, StatusMessage, TextField, TextLink } from '@/shared/ui';

import * as authApi from '../api/authApi';
import { PASSWORD_REFUSED, registrationErrorMessage } from '../lib/authErrors';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  REGISTRATION_FIELDS,
  type RegistrationErrors,
  type RegistrationField,
  type RegistrationForm,
  validateRegistration,
} from '../lib/registrationValidation';
import { pathAfterSignIn } from '../lib/redirect';
import { authCubes } from './authCubes';
import styles from './AuthForm.module.css';
import { AuthMotto, AuthPage } from './AuthPage';
import type { CheckEmailLocationState } from './CheckEmailPage';
import { GoogleButton } from './GoogleButton';

const EMPTY_FORM: RegistrationForm = { username: '', email: '', password: '' };

/** What the server says about single fields. */
function serverFieldErrors(error: unknown): RegistrationErrors {
  if (!(error instanceof ApiError) || error.status !== 422) return {};
  const errors: RegistrationErrors = {};
  for (const field of REGISTRATION_FIELDS) {
    const message = fieldMessage(error, field);
    if (message) errors[field] = message;
  }
  // Every other rule names its field; only the one against known passwords does not.
  return Object.keys(errors).length > 0 ? errors : { password: PASSWORD_REFUSED };
}

export function RegisterPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const isMounted = useMounted();
  const hasGoogle = useFeature('google_sign_in');
  const [values, setValues] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<RegistrationErrors>({});
  const [failure, setFailure] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  const usernameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  function showErrors(errors: RegistrationErrors) {
    setFieldErrors(errors);
    const refs = { username: usernameRef, email: emailRef, password: passwordRef };
    const first = REGISTRATION_FIELDS.find((field) => errors[field]);
    if (first) refs[first].current?.focus();
  }

  function update(field: RegistrationField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setFailure(undefined);
    const errors = validateRegistration(values);
    showErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const account = await authApi.register({
        email: values.email.trim(),
        username: values.username.trim(),
        password: values.password,
      });
      if (!isMounted()) return;
      const state: CheckEmailLocationState = { email: account.email };
      await navigate('/check-email', { state });
    } catch (error) {
      if (!isMounted()) return;
      // Everything typed is kept, so the user can correct it and retry.
      setSubmitting(false);
      const serverErrors = serverFieldErrors(error);
      if (Object.keys(serverErrors).length > 0) showErrors(serverErrors);
      else setFailure(registrationErrorMessage(error));
    }
  }

  return (
    <AuthPage
      title={t`Create your account`}
      lead={t`It is free, and so is the whole beginner course.`}
      shortOnPhone
      cube={authCubes.notation}
      foot={
        <AuthMotto>
          <Trans>From the first turn to a full solve</Trans>
        </AuthMotto>
      }
    >
      <form className={styles.form} noValidate onSubmit={handleSubmit}>
        {failure && (
          <StatusMessage tone="error" boxed className={styles.alert}>
            {failure}
          </StatusMessage>
        )}
        <div className={styles.fields}>
          <TextField
            ref={usernameRef}
            label={t`Username`}
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            hint={t`3 to 30 letters, digits or underscores.`}
            value={values.username}
            maxLength={30}
            required
            readOnly={submitting}
            error={fieldErrors.username}
            onChange={(event) => update('username', event.target.value)}
          />
          <TextField
            ref={emailRef}
            label={t`Email`}
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={values.email}
            maxLength={254}
            required
            readOnly={submitting}
            error={fieldErrors.email}
            onChange={(event) => update('email', event.target.value)}
          />
          <PasswordField
            ref={passwordRef}
            label={t`Password`}
            name="password"
            autoComplete="new-password"
            hint={t`At least ${PASSWORD_MIN_LENGTH} characters.`}
            value={values.password}
            maxLength={PASSWORD_MAX_LENGTH}
            required
            readOnly={submitting}
            error={fieldErrors.password}
            onChange={(event) => update('password', event.target.value)}
          />
        </div>
        <Button
          type="submit"
          fullWidth
          className={styles.submit}
          loading={submitting}
          loadingLabel={t`Creating your account`}
        >
          <Trans>Create account</Trans>
        </Button>
      </form>
      {hasGoogle && (
        <GoogleButton
          fullWidth
          purpose="SIGN_IN"
          returnTo={pathAfterSignIn(location)}
          className={styles.google}
        />
      )}
      <p className={styles.below}>
        <Trans>
          Already have one?{' '}
          <TextLink to="/login" state={location.state}>
            Sign in
          </TextLink>
        </Trans>
      </p>
      <p className={styles.privacy}>
        <Trans>
          What Cubiland stores is explained under <TextLink to="/privacy">Privacy</TextLink>.
        </Trans>
      </p>
    </AuthPage>
  );
}
