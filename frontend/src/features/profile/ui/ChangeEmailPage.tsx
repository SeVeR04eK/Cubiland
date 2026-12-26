import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import {
  accountErrorMessage,
  accountQuery,
  authApi,
  type CurrentUser,
  PASSWORD_MAX_LENGTH,
  pictureOf,
  useAuthStore,
  validateEmail,
} from '@/features/identity';
import { ApiError } from '@/services/api';
import { useMounted } from '@/shared/lib/useMounted';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, PasswordField, StatusMessage, TextField, toast } from '@/shared/ui';

import accountStyles from './AccountPage.module.css';
import styles from './EditProfilePage.module.css';
import { ProfileMat } from './ProfileMat';

interface EmailErrors {
  email?: string;
  password?: string;
}

/** What an answer says about one of the fields; anything else is about neither. */
function serverErrors(error: unknown): EmailErrors | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status === 400) return { password: 'This is not your password.' };
  if (error.status === 409) return { email: 'An account already uses this address.' };
  if (error.status === 422) return { email: 'Enter a valid email address.' };
  return null;
}

/** Asks for another address, which is used once the link sent there is opened. */
export function ChangeEmailPage() {
  usePageTitle('Change email');
  const user = useAuthStore((state) => state.user);
  return user && <EmailEditor user={user} />;
}

function EmailEditor({ user }: { user: CurrentUser }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isMounted = useMounted();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<EmailErrors>({});
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  function refuse(found: EmailErrors) {
    setErrors(found);
    (found.email ? emailRef : passwordRef).current?.focus();
  }

  const request = useMutation({
    mutationFn: ({ address, secret }: { address: string; secret: string }) =>
      authApi.requestEmailChange(address, secret),
    onSuccess: async (_, { address }) => {
      void queryClient.invalidateQueries({ queryKey: accountQuery().queryKey });
      toast.success('We have sent you a link', {
        description: `Open the email to ${address} to use this address.`,
      });
      if (isMounted()) await navigate('/account');
    },
    onError: (error) => {
      const found = serverErrors(error);
      if (found) refuse(found);
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.isPending) return;
    const found: EmailErrors = {
      email: validateEmail(email),
      password: password ? undefined : 'Enter your password.',
    };
    if (found.email || found.password) {
      request.reset();
      refuse(found);
      return;
    }
    request.mutate({ address: email.trim(), secret: password });
  }

  const failure =
    request.isError && !serverErrors(request.error) ? accountErrorMessage(request.error) : null;
  return (
    <main className={accountStyles.page}>
      <ProfileMat
        isPreview
        name={user.display_name}
        picture={pictureOf(user)}
        username={user.username}
      >
        <p className={styles.note}>
          We send a link to the new address. Your old one stays until you open it.
        </p>
      </ProfileMat>
      <div data-ground="sheet" className={accountStyles.sheet}>
        <div>
          <h1 className={styles.title}>Change email</h1>
          <form className={styles.form} noValidate onSubmit={handleSubmit}>
            {failure && (
              <StatusMessage tone="error" boxed>
                {failure}
              </StatusMessage>
            )}
            <TextField
              ref={emailRef}
              label="New email"
              name="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              required
              readOnly={request.isPending}
              error={errors.email}
              onChange={(event) => {
                setEmail(event.target.value);
                setErrors((shown) => ({ ...shown, email: undefined }));
              }}
            />
            <PasswordField
              ref={passwordRef}
              label="Password"
              name="password"
              autoComplete="current-password"
              hint="The one you sign in with."
              value={password}
              maxLength={PASSWORD_MAX_LENGTH}
              required
              readOnly={request.isPending}
              error={errors.password}
              onChange={(event) => {
                setPassword(event.target.value);
                setErrors((shown) => ({ ...shown, password: undefined }));
              }}
            />
            <div className={styles.actions}>
              <Button type="submit" loading={request.isPending} loadingLabel="Sending">
                Send the link
              </Button>
              <ButtonLink to="/account" kind="secondary">
                Cancel
              </ButtonLink>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}
