import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type FormEvent, useRef, useState } from 'react';

import { ApiError } from '@/services/api';
import { useMounted } from '@/shared/lib/useMounted';
import { Button, StatusMessage, TextField, TextLink } from '@/shared/ui';

import { registerWithGoogle } from '../api/googleApi';
import { accountErrorMessage } from '../lib/authErrors';
import { validateUsername } from '../lib/registrationValidation';
import { useAuthStore } from '../model/authStore';
import { authCubes } from './authCubes';
import styles from './AuthForm.module.css';
import { AuthMotto, AuthPage } from './AuthPage';
import { WithGoogleIdentity } from './WithGoogleIdentity';

/** The one thing that Google does not say about a new user is what others call them. */
export function GoogleRegisterPage() {
  return <WithGoogleIdentity>{(email) => <UsernameForm email={email} />}</WithGoogleIdentity>;
}

function UsernameForm({ email }: { email: string }) {
  const isMounted = useMounted();
  const openSession = useAuthStore((state) => state.openSession);
  const [username, setUsername] = useState('');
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
    const problem = validateUsername(username);
    if (problem) {
      refuse(problem);
      return;
    }

    setSubmitting(true);
    try {
      // The guard of this page then opens the next one.
      await openSession(() => registerWithGoogle(username.trim()));
    } catch (reason) {
      if (!isMounted()) return;
      setSubmitting(false);
      const status = reason instanceof ApiError ? reason.status : null;
      if (status === 409) refuse(t`This username is taken. Choose another.`);
      else if (status === 422) refuse(t`Use 3 to 30 letters, digits or underscores.`);
      else if (status === 410) setFailure(t`This took too long. Go back and choose Google again.`);
      else setFailure(accountErrorMessage(reason));
    }
  }

  return (
    <AuthPage
      isNextStep
      title={t`Choose a username`}
      lead={
        <>
          <Trans>
            Your account will belong to <strong>{email}</strong>. You sign in with Google, so there
            is no password.
          </Trans>
        </>
      }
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
            ref={fieldRef}
            label={t`Username`}
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            hint={t`3 to 30 letters, digits or underscores.`}
            value={username}
            maxLength={30}
            required
            readOnly={submitting}
            error={error}
            onChange={(event) => {
              setUsername(event.target.value);
              setError(undefined);
            }}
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
      <p className={styles.below}>
        <Trans>
          Not this address? <TextLink to="/register">Start again</TextLink>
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
