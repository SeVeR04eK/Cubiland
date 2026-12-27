import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import {
  type Account,
  accountErrorMessage,
  accountQuery,
  authApi,
  GoogleButton,
  PASSWORD_MAX_LENGTH,
  pictureOf,
  useAuthStore,
  useGoogleReturn,
  validateEmail,
} from '@/features/identity';
import { ApiError } from '@/services/api';
import { useMounted } from '@/shared/lib/useMounted';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, PasswordField, StatusMessage, TextField, toast } from '@/shared/ui';

import accountStyles from './AccountPage.module.css';
import styles from './EditProfilePage.module.css';
import { ProfileMat } from './ProfileMat';
import { WithAccount } from './WithAccount';

interface EmailErrors {
  email?: string;
  password?: string;
}

/** What an answer says about one of the fields; anything else is about neither. */
function serverErrors(error: unknown): EmailErrors | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status === 400) return { password: t`This is not your password.` };
  if (error.status === 409) return { email: t`An account already uses this address.` };
  if (error.status === 422) return { email: t`Enter a valid email address.` };
  return null;
}

/** Asks for another address, which is used once the link sent there is opened. */
export function ChangeEmailPage() {
  usePageTitle(t`Change email`);
  return <WithAccount>{(account) => <EmailPage account={account} />}</WithAccount>;
}

function EmailPage({ account }: { account: Account }) {
  const user = useAuthStore((state) => state.user);
  const fromGoogle = useGoogleReturn();
  const [isShown, setIsShown] = useState(fromGoogle === 'confirmed');
  const [googleFailure, setGoogleFailure] = useState(
    fromGoogle === 'failed' ? t`That did not work with Google. Try it again in a moment.` : null,
  );
  if (!user) return null;

  // Without a password, only the Google account can show that it is the owner.
  const hasPassword = account.has_password;
  return (
    <main className={accountStyles.page}>
      <ProfileMat
        isPreview
        name={user.display_name}
        picture={pictureOf(user)}
        username={user.username}
      >
        <p className={styles.note}>
          <Trans>We send a link to the new address. Your old one stays until you open it.</Trans>
        </p>
      </ProfileMat>
      <div data-ground="sheet" className={accountStyles.sheet}>
        <div>
          <h1 className={styles.title}>
            <Trans>Change email</Trans>
          </h1>
          {hasPassword || isShown ? (
            <EmailEditor
              hasPassword={hasPassword}
              onNotShown={() => {
                setIsShown(false);
                setGoogleFailure(
                  t`That was another Google account, or it is too long ago. Show it once more.`,
                );
              }}
            />
          ) : (
            <div className={styles.form}>
              {googleFailure && (
                <StatusMessage tone="error" boxed>
                  {googleFailure}
                </StatusMessage>
              )}
              <p>
                <Trans>
                  First show that it is you. Go on as <strong>{account.google_email}</strong>, the
                  Google account with which you sign in.
                </Trans>
              </p>
              <div className={styles.actions}>
                <GoogleButton purpose="CONFIRM" returnTo="/account/email" />
                <ButtonLink to="/account" kind="secondary">
                  <Trans>Cancel</Trans>
                </ButtonLink>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

interface EmailEditorProps {
  hasPassword: boolean;
  /** The server does not know any more, or not at all, that it is the owner. */
  onNotShown: () => void;
}

function EmailEditor({ hasPassword, onNotShown }: EmailEditorProps) {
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
    mutationFn: ({ address, secret }: { address: string; secret?: string }) =>
      authApi.requestEmailChange(address, secret),
    onSuccess: async (_, { address }) => {
      void queryClient.invalidateQueries({ queryKey: accountQuery().queryKey });
      toast.success(t`We have sent you a link`, {
        description: t`Open the email to ${address} to use this address.`,
      });
      if (isMounted()) await navigate('/account');
    },
    onError: (error) => {
      const found = serverErrors(error);
      if (found?.password && !hasPassword) onNotShown();
      else if (found) refuse(found);
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.isPending) return;
    const found: EmailErrors = {
      email: validateEmail(email),
      password: password || !hasPassword ? undefined : t`Enter your password.`,
    };
    if (found.email || found.password) {
      request.reset();
      refuse(found);
      return;
    }
    request.mutate({ address: email.trim(), secret: hasPassword ? password : undefined });
  }

  const failure =
    request.isError && !serverErrors(request.error) ? accountErrorMessage(request.error) : null;
  return (
    <form className={styles.form} noValidate onSubmit={handleSubmit}>
      {failure && (
        <StatusMessage tone="error" boxed>
          {failure}
        </StatusMessage>
      )}
      <TextField
        ref={emailRef}
        label={t`New email`}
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
      {hasPassword && (
        <PasswordField
          ref={passwordRef}
          label={t`Password`}
          name="password"
          autoComplete="current-password"
          hint={t`The one you sign in with.`}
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
      )}
      <div className={styles.actions}>
        <Button type="submit" loading={request.isPending} loadingLabel={t`Sending`}>
          <Trans>Send the link</Trans>
        </Button>
        <ButtonLink to="/account" kind="secondary">
          <Trans>Cancel</Trans>
        </ButtonLink>
      </div>
    </form>
  );
}
